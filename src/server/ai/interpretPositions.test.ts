import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { fillQueryDefaults } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret, interpretedSchema } from "./interpret";

const data = loadDataset("data/seed");
const date = "2026-12-17";
const sing = { field: "skillIds", value: "skl_live_singing" } as const;
const improv = { field: "skillIds", value: "skl_improvisation" } as const;
const platform = { field: "platforms", value: "tiktok" } as const;
const pair = { resultType: "groups" as const, positions: [sing, improv] };
const current = fillQueryDefaults(pair);
const counted = pair.positions.map((condition) => ({ operator: "at_least", count: 1, condition }));

it.each(["Vreau o pereche. Unul să cânte live și celălalt să facă improvizație.",
  "Find a pair, one must sing live and the other must improvise."])("keeps the two positions distinct for %s", async (text) => {
  const model = fakeModel({ resultType: "groups", groupConditions: counted }, pair);
  const { query } = await interpret(text, data, date, model.callModel);
  expect(model.sent[1].user).toContain("positions");
  expect(query).toEqual(current);
  const groups = runEngine(query, data, date).opportunities;
  expect(groups.length).toBeGreaterThan(0);
  for (const o of groups) expect(new Set(o.positionTalentIds).size).toBe(2);
});

it("keeps independent counts free to overlap and disallows replacing counts with positions", () => {
  const schema = interpretedSchema(data, "Vreau o pereche. Cel puțin unul să cânte live și cel puțin unul să improvizeze.");
  expect(schema.safeParse(pair).success).toBe(false);
  expect(schema.parse({ resultType: "groups", groupConditions: counted }).query.positions).toEqual([]);
  const credits = interpretedSchema(data, "Find two guests with one song and another video.");
  expect(credits.safeParse({ resultType: "groups", condition: { and: [
    { history: { types: ["song"] } }, { history: { types: ["music_video"] } },
  ] } }).success).toBe(true);
});

it("rejects collapsed or duplicated profiles even without an explicit group noun", () => {
  const schema = interpretedSchema(data, "Vreau un artist trap care cântă live și un creator de comedie activ pe TikTok.");
  const answer = { ...pair, positions: [{ and: [{ field: "genreIds", value: "gen_trap" }, sing] },
    { and: [{ field: "genreIds", value: "gen_comedy" }, platform] }] };
  expect(schema.safeParse({ resultType: "people", platforms: ["tiktok"] }).success).toBe(false);
  expect(schema.safeParse({ ...answer, platforms: ["tiktok"] }).success).toBe(false);
  const { query } = schema.parse(answer);
  expect(runEngine(query, data, date).opportunities).toHaveLength(4);
});

it("only counts people joining INNA and checks who filled each position", () => {
  const schema = interpretedSchema(data, "Vreau un trio cu INNA în care cel puțin o persoană să cânte live.");
  const trio = { anchorType: "talent", anchorId: "tal_inna", resultType: "groups", groupSize: 3 };
  expect(schema.safeParse({ ...trio, skillIds: [sing.value] }).success).toBe(false);
  const { query } = schema.parse({ ...trio, groupConditions: counted.slice(0, 1), positions: pair.positions });
  const result = runEngine(query, data, date);
  expect(result.opportunities.length).toBeGreaterThan(0);
  for (const o of result.opportunities) {
    expect(o.positionTalentIds).not.toContain(trio.anchorId);
    expect(o.groupEvidence?.[0].talentIds).not.toContain(trio.anchorId);
    expect(o.groupEvidence?.[0].talentIds).toContain(o.positionTalentIds?.[0]);
  }
});

it("can exclude a named Talent for one position without excluding them from the group", () => {
  const positions = [{ and: [sing, { not: { field: "talentId", value: "tal_mira" } }] }, improv];
  const schema = interpretedSchema(data, "A pair. One must sing live, excluding MIRA, the other must improvise.");
  expect(schema.parse({ ...pair, positions }).query.excludeTalentIds).toEqual([]);
  expect(schema.safeParse(pair).success).toBe(false);
});

it("retains the unrelated position on a paused history request and validates IDs inside positions", () => {
  const text = "Find a singer and a producer with a NIBIRU campaign.";
  const schema = interpretedSchema(data, text, undefined, false, date);
  const positions = [sing, { and: [{ field: "talentTypes", value: "producer" },
    { history: { projectId: "prj_nibiru", types: ["brand_campaign"] } }] }];
  const { query } = schema.parse({ ...pair, positions });
  expect(query.unverified).toEqual([text]);
  expect(query.positions).toEqual([sing]);
  expect(runEngine(query, data, date).opportunities).toEqual([]);
  expect(schema.safeParse({ ...pair, positions: [sing, { history: { projectId: "prj_unknown" } }] }).success).toBe(false);
});

it("refines one position, preserves both on common changes and clears assignments when leaving groups", () => {
  const follow = (text: string, patch: object) =>
    interpretedSchema(data, text, current).parse({ mode: "refine", ...patch }).query;
  const positions = [sing, { and: [improv, platform] }];
  expect(follow("A doua persoană trebuie să fie și pe TikTok.", { positions }).positions).toEqual(positions);
  expect(follow("Fără externi", { includeExternal: false }).positions).toEqual(pair.positions);
  expect(follow("Show individuals", { resultType: "people" }).positions).toEqual([]);
  expect(follow("Just a host and a guest", { roleSlots: ["host", "guest"] }).positions).toEqual([]);
});

it("retries a refinement missing the unchanged position", async () => {
  const changed = { and: [improv, platform] };
  const model = fakeModel({ mode: "refine", positions: [changed] }, { mode: "refine", positions: [sing, changed] });
  const result = await interpret("The second person must also be on TikTok.", data, date, model.callModel, undefined, current);
  expect(result.query.positions).toEqual([sing, changed]);
});

it("allows a named exclusion scoped to one partner in an idea", async () => {
  const positions = [{ and: [sing, { not: { field: "talentId", value: "tal_mira" } }] }, improv];
  const model = fakeModel({ anchorType: "talent", anchorId: "tal_inna", resultType: "ideas", groupSize: 3, positions });
  const result = await interpret("New show idea with INNA in a trio. One must sing live, excluding MIRA, and the other must improvise.",
    data, date, model.callModel);
  expect(result.query.positions).toEqual(positions);
});

it("rejects moving the fixed Talent into a position that can also satisfy the count", () => {
  const schema = interpretedSchema(data, "Vreau un trio cu INNA în care cel puțin o persoană să cânte live.");
  const answer = { resultType: "groups", groupSize: 3, groupConditions: counted.slice(0, 1) };
  expect(schema.safeParse({ ...answer, positions: [{ field: "talentId", value: "tal_inna" }] }).success).toBe(false);
  expect(schema.safeParse({ ...answer, anchorType: "talent", anchorId: "tal_inna" }).success).toBe(true);
});
