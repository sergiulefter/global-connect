import { expect, it } from "vitest";
import { buildMeta } from "../../app/api/meta/meta";
import { runEngine } from "../../engine/engine";
import { fillQueryDefaults } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { compareFacts, measure, summarize } from "./evaluation";
import { evaluationCases } from "./evaluationCases";

const data = loadDataset("data/seed");
const meta = buildMeta({ data, dataVersion: 6, pendingProposalCount: 0 });
const scenarios = evaluationCases(meta, "ro", "scenarios");

it.each(["ro", "plain", "en"] as const)("builds all 110 independent controls and editorial cases for %s", (variant) => {
  const catalogue = evaluationCases(meta, variant, "catalogue");
  const extra = evaluationCases(meta, variant, "scenarios");
  expect(catalogue).toHaveLength(90);
  expect(extra).toHaveLength(20);
  expect(new Set(catalogue.map(item => item.id)).size).toBe(90);
  expect(evaluationCases(meta, variant, "catalogue", [76, 85])).toEqual([]);
  const [film, streaming] = evaluationCases(meta, variant, "catalogue", [97, 100]);
  expect(film.id).toBe(`catalogue-${variant}-97`);
  expect(film.text).toContain("film");
  expect(streaming.id).toBe(`catalogue-${variant}-100`);
  expect(streaming.text).toContain("streaming");
  for (const item of [...catalogue, ...extra]) {
    expect(item.text.length).toBeGreaterThan(5);
    expect(item.text).not.toContain("undefined");
    if (variant === "plain") expect(item.text).not.toMatch(/[ăâîșț]/i);
  }
  for (const item of extra) if (item.kind === "facts") {
    // The cases list who qualifies; engine.test.ts covers the order.
    const actual = runEngine(item.query, data, "2026-12-17").facts!.map((f) => f.talentId);
    expect(actual.sort()).toEqual([...item.expected].sort());
  }
});

it("carries the actual prior Query into a refinement and never supplies expected answers", async () => {
  const first = scenarios[0], second = scenarios[1];
  if (first.kind !== "facts" || second.kind !== "facts") throw Error();
  const prior = { ...first.query, platforms: ["youtube" as const] };
  const sent: unknown[] = [];
  const result = await measure(second, async (path, body) => {
    sent.push(body);
    if (path === "/api/ai/interpret") return { query: sent.length === 1 ? prior : second.query, warnings: [] };
    expect(path).toBe("/api/opportunities");
    return { ...runEngine(second.query, data, "2026-12-17"), anchor: null, dataVersion: 6, query: second.query };
  }, 6, true);
  expect(sent[0]).toEqual({ text: first.text, language: "ro" });
  expect(sent[1]).toEqual({ text: second.text, language: "ro", current: prior });
  expect(result.refinement).toBe(true);
});

it("distinguishes identical ids from identical conditions and rejects version drift", async () => {
  const first = scenarios[0];
  if (first.kind !== "facts") throw Error();
  const other = fillQueryDefaults({ intent: "facts" });
  expect(compareFacts(first, other, first.expected)).toMatchObject({ results: true, exactQuery: false, identities: false, pass: false });
  await expect(measure(first, async () => ({ ...runEngine(first.query, data, "2026-12-17"),
    anchor: null, dataVersion: 7, query: first.query }), 6, false)).rejects.toThrow("Data Version changed");
});

it("distinguishes a paused unsupported request from a broad ranking", async () => {
  const results = [];
  for (const unverified of [[scenarios[6].text], []]) {
    results.push(await measure(scenarios[6], async () => ({ query: fillQueryDefaults({ unverified }), warnings: [] }), 6, true));
  }
  expect(summarize(results).metrics.paused).toEqual({ passed: 1, checked: 2 });
});

it("still tests a request to replace a selection when the preceding search paused", async () => {
  const calls: unknown[] = [];
  const result = await measure(scenarios[8], async (_, body) => {
    calls.push(body);
    return { query: fillQueryDefaults({ unverified: ["group"] }), warnings: [] };
  }, 6, true);
  expect(calls).toHaveLength(2);
  expect(calls[1]).not.toHaveProperty("current");
  expect(result.paused).toBe(true);
  expect(result.pass).toBe(false);
});

it("requires a selection clarification when only the search is available", async () => {
  const item = scenarios[8];
  const result = await measure(item, async (_, body) => (body as { current?: unknown }).current
    ? { query: fillQueryDefaults({ unverified: [item.text] }), warnings: [{ code: "out_of_scope", params: { reason: "selection" } }] }
    : { query: fillQueryDefaults({ resultType: "groups" }), warnings: [] }, 6, true);
  expect(result).toMatchObject({ pass: true, paused: true, limitation: "selection" });
});

it("checks both participants and the exclusion on a revision, without accepting a generic substitute", async () => {
  for (const [text, expected] of [["Delia cântă. The Motans răspunde pe YouTube.", true],
    ["Vocea Deliei îl surprinde pe The Motans.", true], ["Delia cântă. The Motans răspunde pe TikTok.", false], ["Delia cântă. Publicul dansează.", false]] as const) {
    const row = await measure(scenarios[12], async (path, body) => {
      if (path === "/api/ai/pitch") return { pitch: { title: "Test", text }, cached: false };
      const { query } = body as { query: ReturnType<typeof fillQueryDefaults> };
      return { ...runEngine(query, data, "2026-12-17"), anchor: null, dataVersion: 6, query };
    }, 6, true);
    expect(row.pass).toBe(expected);
  }
});

it.each([
  ["Delia și The Motans, într-un singur cadru, fără a cânta.", true],
  ["Delia and The Motans, in one continuous take without singing.", true],
  ["A single-take film with The Motans and Delia, without speaking or singing.", true],
  ["The Motans and Delia in one shot. Delia sings the chorus.", false],
  ["Delia și The Motans încep să cânte într-un singur cadru.", false],
  ["Delia și The Motans într-un montaj.", false],
])("recognizes the one-take direction and distinguishes a negated vocal performance in %s", async (text, expected) => {
  const row = await measure(scenarios[10], async (path, body) => {
    if (path === "/api/ai/pitch") return { pitch: { title: "Test", text }, cached: false };
    const { query } = body as { query: ReturnType<typeof fillQueryDefaults> };
    return { ...runEngine(query, data, "2026-12-17"), anchor: null, dataVersion: 6, query };
  }, 6, true);
  expect(row.pass).toBe(expected);
});

it("requires the actual ranked guest pairs and rejects a common skill filter", async () => {
  const item = scenarios[7];
  if (item.kind !== "groups") throw Error();
  for (const correct of [true, false]) {
    const result = await measure(item, async (path, body) => {
      if (path === "/api/ai/interpret") return {
        query: correct ? item.query : { ...item.query, groupConditions: [], skillIds: ["skl_improvisation"] }, warnings: [],
      };
      const { query } = body as { query: typeof item.query };
      return { ...runEngine(query, data, "2026-12-17"), anchor: null, dataVersion: 6, query };
    }, 6, true);
    expect(result.pass).toBe(correct);
    expect(result.results).toBe(correct);
  }
});

it("accepts reversed Skills on case 85 without ignoring missing evidence", async () => {
  const item = evaluationCases(meta, "ro", "catalogue", [95])[0];
  if (item.kind !== "facts") throw Error();
  const query = { ...item.query, skillIds: [...item.query.skillIds].reverse() };
  const date = "2026-12-17";
  const result = runEngine(query, data, date);
  const check = () => measure(item, async (path) => path.endsWith("interpret")
    ? { query, warnings: [] } : { ...result, query, dataVersion: 6, anchor: null }, 6, true, { data, date });
  expect(await check()).toMatchObject({ exactQuery: true, pass: true, evidence: true });
  result.facts![0].skillIds.pop();
  expect(await check()).toMatchObject({ results: true, pass: false, evidence: false });
});

it("fails an otherwise correct answer with a changed credit role", async () => {
  const item = scenarios[0];
  if (item.kind !== "facts") throw Error();
  const date = "2026-12-17";
  const result = runEngine(item.query, data, date);
  result.facts![0].credits[0].role = "director";
  const check = await measure(item, async () => ({ ...result, query: item.query, dataVersion: 6, anchor: null }),
    6, false, { data, date });
  expect(check).toMatchObject({ results: true, evidence: false, pass: false });
});

it("reports equivalent profile predicates separately without relaxing the reference", () => {
  const item = evaluationCases(meta, "ro", "catalogue", [95])[0];
  if (item.kind !== "facts") throw Error();
  const skills = item.query.skillIds.map((value) => ({ field: "skillIds" as const, value }));
  const asCondition = (condition: typeof item.query.condition) => compareFacts(item,
    { ...item.query, skillIds: [], condition }, item.expected);
  expect(asCondition({ and: skills })).toMatchObject({ results: true, pass: false, sameFilters: true });
  expect(asCondition({ or: skills }).sameFilters).toBe(false);
  expect(asCondition({ not: skills[0] }).sameFilters).toBe(false);
  expect(asCondition({ history: { types: ["film"] } }).sameFilters).toBe(false);
});

it.each(["ro", "plain", "en"] as const)("checks dated pair evidence in scenarios 3 and 6 in %s", async variant => {
  const cases = evaluationCases(meta, variant, "scenarios", [3, 6]);
  expect(cases).toHaveLength(2);
  for (const item of cases) {
    if (item.kind !== "projects") throw Error("Expected pair evidence");
    const date = "2026-12-21";
    const result = runEngine(item.query, data, date);
    const answer = { ...result, anchor: null, dataVersion: 6, query: item.query };
    const run = () => measure(item, async path => path === "/api/ai/interpret"
      ? { query: item.query, warnings: [] } : answer, 6, true, { data, date });
    expect(await run()).toMatchObject({ pass: true, exactQuery: true, results: true, evidence: true });
    const credit = result.projectFacts!.credits[0];
    const [first, second] = credit.participants;
    [first.role, second.role] = [second.role, first.role];
    expect(await run()).toMatchObject({ pass: false, results: true, evidence: false });
    result.projectFacts!.credits.pop();
    expect(await run()).toMatchObject({ pass: false, results: false });
  }
});

it("fails scenario 5 on a refusal or a missing writing credit even if the Engine reference agrees", async () => {
  const item = scenarios[4];
  if (item.kind !== "projects") throw Error("Expected a recording");
  const paused = await measure(item, async () => ({ query: fillQueryDefaults({ unverified: [item.text] }),
    warnings: [{ code: "out_of_scope", params: { reason: "missing_credits" } }] }), 6, true);
  expect(paused).toMatchObject({ pass: false, falseRefusal: true });
  const result = runEngine(item.query, data, "2026-12-24");
  const run = () => measure(item, async path => path === "/api/ai/interpret"
    ? { query: item.query, warnings: [] } : { ...result, anchor: null, dataVersion: 6, query: item.query }, 6, true);
  expect(await run()).toMatchObject({ pass: true, results: true });
  result.projectFacts!.recording!.lyrics = [];
  expect(await run()).toMatchObject({ pass: false, results: false });
});
