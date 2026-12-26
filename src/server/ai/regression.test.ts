import { expect, it } from "vitest";
import { buildMeta } from "../../app/api/meta/meta";
import { mergeConstraints } from "../../shared/pitchConstraints";
import { pitchBodySchema } from "../../shared/api";
import { fillQueryDefaults, type Query } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { sorted } from "../db/snapshot";
import { archive, inspectQuestion } from "./regressionArchive";
import { checkProbe, conversation, probes, revisionChain } from "./regressionFlows";
import { localRegression } from "./regressionLocal";

const store = { data: sorted(loadDataset("data/seed")), dataVersion: 9, pendingProposalCount: 0 };
const meta = buildMeta(store);
const request = localRegression(store, "2026-12-21", false);

it("forbids inference and writes in the structured run", async () => {
  for (const path of ["/api/ai/interpret", "/api/ai/pitch", "/api/ai/extract", "/api/proposals"]) {
    await expect(request(path)).rejects.toThrow("unavailable");
  }
});

it("reports overlapping handoff questions twice with different IDs and never treats historical answers as truth", async () => {
  const text = "Cine a fost invitat?";
  const fixture = (name: string) => {
    if (name === "demo-scenarii") return [[text]];
    if (name.startsWith("reguli-baza")) return { rows: [{ q: text, query: { intent: "facts" } }] };
    return [{ g: "guest", t: [[text]] }];
  };
  const set = archive(fixture);
  expect(set).toMatchObject({ duplicates: 1, distinct: 1 });
  expect(new Set(set.items.map(i => i.id)).size).toBe(2);
  const row = await inspectQuestion(set.items[0], async (path, body) => {
    expect(path).toBe("/api/ai/interpret");
    expect(body).not.toHaveProperty("current");
    return { query: fillQueryDefaults({ unverified: [text] }), warnings: [] };
  }, 9);
  expect(row).toMatchObject({ review: true, paused: true, sameAsArchive: false, answer: null });
  expect(row).not.toHaveProperty("pass");
  expect(() => archive(name => name === "reguli-baza-3" ? { rows: [] } : fixture(name))).toThrow("Incomplete");
});

const guests = fillQueryDefaults({ anchorType: "project", anchorId: "prj_testul_poligraf", roles: ["guest"] });

it("routes a replacement against the first displayed group and checks the named member", async () => {
  const query = { ...guests, resultType: "groups" as const, collaboration: "never_worked" as const };
  const flow = await conversation(probes[2], meta, (path, body) => path.endsWith("interpret")
    ? Promise.resolve({ query, warnings: [] }) : request(path, body));
  expect(checkProbe(2, flow)).toBe(true);
  flow.turns[1].order = flow.turns[0].order;
  expect(checkProbe(2, flow)).toBe(false);
});

it("uses the last valid answer after refusal and verifies the whole roster after undo", async () => {
  const original = { ...guests, roles: ["comedian" as const] };
  const seen: (Query | undefined)[] = [];
  const flow = await conversation([probes[1][0], "Cât costă?", ...probes[1].slice(1)], meta, async (path, body) => {
    if (!path.endsWith("interpret")) return request(path, body);
    const { current, text } = body as { current?: Query; text: string };
    seen.push(current);
    const query = text === "Cât costă?" ? fillQueryDefaults({ unverified: [text] })
      : current ? { ...current, talentTypes: ["youtuber"] } : original;
    return { query, warnings: [] };
  });
  expect(seen).toEqual([undefined, original, original]);
  expect(checkProbe(1, flow)).toBe(true);
});

it.each(["ro", "en"] as const)("feeds every actual draft and retained constraint into the next %s edit", async language => {
  let calls = 0;
  const result = await revisionChain(language, async (path, body) => {
    if (!path.endsWith("pitch")) return request(path, body);
    const { revise } = pitchBodySchema.parse(body);
    if (calls) expect(revise?.idea.title).toBe("Cut " + calls);
    const constraints = revise ? mergeConstraints(revise.constraints ?? [], revise.request) : [];
    calls++;
    return { cached: false, constraints, pitch: { title: "Cut " + calls, text: "Delia and The Motans pose." } };
  }, 9);
  expect(calls).toBe(7);
  expect(result.drafts.at(-2)?.constraints).toContainEqual(expect.objectContaining({ kind: "duration", amount: 30 }));
  expect(result.drafts.at(-2)?.constraints).toContainEqual(expect.objectContaining({ kind: "note", text: result.drafts[1].edit }));
  expect(result.drafts.at(-1)?.constraints).toEqual([]);
  expect(result.pass).toBe(false);
});
