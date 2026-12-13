import { isDeepStrictEqual } from "node:util";
import cases from "../../engine/catalogue.cases.json";
import { answerSchema, interpretAnswerSchema, metaSchema } from "../../shared/api";
import { parseQuery } from "../../shared/query";

// Opt-in integration check against a running application. No database writes.
// Only the Romanian question goes to Interpret, never the expected answer.
const origin = new URL(process.env.APP_ORIGIN || "http://localhost:3000");
const live = process.argv.includes("--live");

async function request(path: string, body?: unknown) {
  const response = await fetch(new URL(path, origin), body === undefined ? {} : {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error?.code ?? String(response.status));
  return result;
}

async function evaluate() {
  const meta = metaSchema.parse(await request("/api/meta"));
  if (meta.skills.length !== 39) throw new Error("Expected the cumulative Dataset");
  let correct = 0, sameQuery = 0;
  const timings: number[] = [];
  for (const [i, { prompt, query, expected }] of cases.entries()) {
    const manual = parseQuery(query);
    if (!manual.success) throw new Error(manual.issues.join(", "));
    const start = performance.now();
    try {
      const input = live
        ? interpretAnswerSchema.parse(await request("/api/ai/interpret", { text: prompt, language: "ro" })).query
        : manual.query;
      if (isDeepStrictEqual(input, manual.query)) sameQuery++;
      else console.log("Different Query", i + 1, JSON.stringify(input));
      const answer = answerSchema.parse(await request("/api/opportunities", { query: input }));
      if (answer.dataVersion !== meta.dataVersion) throw new Error("Data Version changed");
      const ids = answer.facts?.map((row) => row.talentId).sort();
      if (isDeepStrictEqual(ids, [...expected].sort())) correct++;
      else console.log("Different results", i + 1, ids?.length, "expected", expected.length);
    } catch (error) {
      console.error("Case", i + 1, error instanceof Error ? error.message : "Request failed");
      if (error instanceof Error && ["ai_timeout", "ai_unreachable", "Data Version changed"].includes(error.message)) break;
    }
    timings.push(Math.round(performance.now() - start));
  }
  timings.sort((a, b) => a - b);
  console.log({ live, version: meta.dataVersion, completed: timings.length, total: cases.length, sameQuery, correct,
    medianMs: timings[Math.floor(timings.length / 2)], p95Ms: timings[Math.floor(timings.length * 0.95)] });
  if (correct !== cases.length || sameQuery !== cases.length) process.exitCode = 1;
}

void evaluate();
