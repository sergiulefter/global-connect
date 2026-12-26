import { expect, it } from "vitest";
import { answerQuery } from "../../app/api/opportunities/answer";
import { fillQueryDefaults, type Query } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { briefs, type Brief } from "./evaluationBriefs";
import { measureBrief, selectBriefs } from "./measureBrief";

const data = loadDataset("data/seed");
const run = { data, date: "2026-12-21", version: 9, live: false };

function answer(query: Query) {
  const result = answerQuery(query, { data, dataVersion: run.version }, run.date);
  if (!result.ok) throw Error(result.message);
  return result.value;
}

it("reserves 30 entire-family controls and keeps every scenario independently addressable", () => {
  expect(briefs.map(b => b.number)).toEqual(Array.from({ length: 100 }, (_, i) => i + 1));
  expect(new Set(briefs.map(b => b.text)).size).toBe(100);
  expect(["factual", "casting", "creative", "commercial"].map(t => briefs.filter(b => b.topic === t).length))
    .toEqual([40, 25, 20, 15]);
  const dev = briefs.filter(selectBriefs(undefined, undefined, true));
  const held = briefs.filter(selectBriefs("control", undefined, true));
  expect([dev.length, held.length]).toEqual([70, 30]);
  expect(held.every(b => !dev.some(d => d.family === b.family))).toBe(true);
  for (const set of [dev, held]) {
    expect(new Set(set.map(b => b.language))).toEqual(new Set(["ro", "en"]));
    expect(set.some(b => b.previousQuestion)).toBe(true);
    expect(set.some(b => b.kind === "pause")).toBe(true);
  }
  expect(briefs.filter(selectBriefs("control", [1, 76]))).toEqual([briefs[75]]);
});

it.each(briefs.filter(b => b.kind === "brief"))("$id validates references and reproduces all Engine evidence without inference", async item => {
  const row = await measureBrief(item, async (path, body) => {
    expect(path).toBe("/api/opportunities");
    return answer((body as { query: Query }).query);
  }, run);
  expect(row).toMatchObject({ pass: true, exactQuery: true, results: true, evidence: true });
  // Two negative controls have no documented connection or no common guest.
  if ([15, 34].includes(item.number)) expect(row.ids).toEqual([]);
  else expect(row.ids?.length).toBeGreaterThan(0);
});

const live = { ...run, live: true };
it("passes the real prior query and rejects correct names with incorrect credit evidence", async () => {
  const item: Brief = briefs[7];
  if (item.kind !== "brief") throw Error();
  const prior = fillQueryDefaults({ intent: "facts", projectFacts: { kind: "songs", talentId: "tal_delia" } });
  const result = await measureBrief(item, async (path, payload) => {
    const body = payload as { text: string; current?: Query };
    if (path === "/api/opportunities") {
      const row = answer(item.query);
      row.projectFacts!.credits[0].sources = [];
      return row;
    }
    if (body.text === item.previousQuestion) return { query: prior, warnings: [] };
    expect(body.current).toEqual(prior);
    return { query: item.query, warnings: [] };
  }, live);
  expect(result).toMatchObject({ pass: false, results: true, evidence: false, refinement: false });
});

it("distinguishes reversed Skill evidence from missing evidence without relaxing exact Query checks", async () => {
  const item = briefs[21];
  if (item.kind !== "brief" || !item.query.condition || !("or" in item.query.condition)) throw Error();
  const query = { ...item.query, condition: { or: [...item.query.condition.or].reverse() } };
  const search = (drop: boolean) => measureBrief(item, async path => {
    if (path.endsWith("interpret")) return { query, warnings: [] };
    const response = answer(query);
    if (drop) response.facts!.find(f => f.skillIds.length === 2)!.skillIds.pop();
    return response;
  }, live);
  expect(await search(false)).toMatchObject({ exactQuery: false, pass: false, sameFilters: true, evidence: true });
  expect(await search(true)).toMatchObject({ results: true, pass: false, evidence: false });
});

it("requires both the right reason and an explicit pause for a fee", async () => {
  const item = briefs[90];
  for (const reason of ["price", "chat"]) {
    const row = await measureBrief(item, async path => {
      expect(path).toBe("/api/ai/interpret");
      return { query: fillQueryDefaults({ unverified: [item.text] }), warnings: [{ code: "out_of_scope", params: { reason } }] };
    }, live);
    expect(row.pass).toBe(reason === "price");
  }
});

it("flags a Pitch that drops the requested duration", async () => {
  const item = briefs[75];
  if (item.kind !== "brief") throw Error();
  const row = await measureBrief(item, async path => {
    if (path === "/api/ai/interpret") return { query: item.query, warnings: [] };
    if (path === "/api/opportunities") return answer(item.query);
    return { pitch: { title: "Vocile", text: "Delia cântă prima strofă. MIRA răspunde cu refrenul." }, cached: false };
  }, live);
  expect(row).toMatchObject({ pass: false, exactQuery: true, pitchEvidence: false });
});
