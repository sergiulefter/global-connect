import { execFileSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { answerSchema, interpretAnswerSchema } from "../../shared/api";
import { parseQuery } from "../../shared/query";
import type { RequestApp } from "./evaluation";
import { sameFactFilters } from "./evaluationFilters";

// The December 19 outputs describe old behaviour, including known failures.
// Compare against them for review only. Never count agreement as a pass.
const revision = "2f471728cd2e57a74c7e7d524c38d20be3c252da";
const question = z.string().trim().min(1).max(500);
const inputs = z.array(z.object({ g: z.string(), t: z.tuple([z.tuple([question])]) }));
const prior = z.object({ rows: z.array(z.object({ q: question, query: z.record(z.string(), z.unknown()) })) });

function archived(name: string) {
  const path = revision + ":pregatire/explorare/tools/" + name + ".json";
  return JSON.parse(execFileSync("git", ["show", path], { encoding: "utf8", maxBuffer: 8_000_000 }));
}

export function archive(read: (name: string) => unknown = archived) {
  const items = ["reguli-fraze", "reguli-teste"].flatMap((file, i) => {
    const rows = inputs.parse(read(file));
    const baseline = prior.parse(read("reguli-baza-" + (3 + i))).rows;
    if (rows.length !== baseline.length) throw Error("Incomplete handoff " + file);
    return rows.map(({ g, t: [[text]] }, j) => {
      const row = baseline[j];
      const reference = parseQuery(row.query);
      if (row.q !== text || !reference.success) throw Error("Invalid handoff reference " + file + " " + (j + 1));
      return { id: file + "-" + (j + 1), family: g, text, reference: reference.query };
    });
  });
  const distinct = new Set(items.map(item => item.text)).size;
  const demos = z.array(z.array(question).nonempty()).parse(read("demo-scenarii"));
  return { revision, items, distinct, duplicates: items.length - distinct, demos };
}

export async function inspectQuestion(item: ReturnType<typeof archive>["items"][number], request: RequestApp, version: number) {
  const { text, reference } = item;
  // Interpret uses only the original text. Do not repair fragmentary prompts
  // with a guessed conversation or supply the historical Query as context.
  const parsed = interpretAnswerSchema.parse(await request("/api/ai/interpret", { text, language: "ro" }));
  const current = parsed.query;
  const paused = !!current.unverified.length || parsed.warnings.some(w => w.code === "out_of_scope");
  const answer = paused ? null : answerSchema.parse(await request("/api/opportunities", { query: current }));
  if (answer && answer.dataVersion !== version) throw Error("Data Version changed");
  return { ...item, review: true, paused, sameAsArchive: isDeepStrictEqual(reference, current),
    sameFilters: sameFactFilters(reference, current), parsed, answer };
}
