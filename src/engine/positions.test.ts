import { it, expect } from "vitest";
import type { Condition } from "../shared/condition";
import { engineResultSchema } from "../shared/opportunity";
import { findUnknownQueryIds, fillQueryDefaults, parseQuery, type QueryInput } from "../shared/query";
import { runEngine } from "./engine";
import { testData } from "./testData";

const today = "2026-12-17";
const data = testData({
  talents: [
    { id: "a", skills: ["sing", "improv"], genres: ["trap"], platforms: ["tiktok"] },
    { id: "b", skills: ["sing"], genres: ["trap"] },
    { id: "c", skills: ["improv"], genres: ["comedy"], platforms: ["tiktok"] },
    { id: "d", isExternal: true, genres: ["comedy"] },
  ],
  projects: [
    { id: "show", type: "video_series", talents: ["d"] },
    { id: "event", type: "festival", talents: ["a"] },
    { id: "episode", type: "episode", parentId: "event", talents: ["c"] },
  ],
});
const sing: Condition = { field: "skillIds", value: "sing" };
const improv: Condition = { field: "skillIds", value: "improv" };
const trap: Condition = { field: "genreIds", value: "trap" };
const tiktok: Condition = { field: "platforms", value: "tiktok" };
const external: Condition = { field: "external", value: "yes" };
const fixed = { anchorType: "talent", anchorId: "a" } as const;
const answer = (positions: Condition[], fields: QueryInput = {}) => engineResultSchema.parse(
  runEngine(fillQueryDefaults({ resultType: "groups", positions, ...fields }), data, today),
);
const ids = (positions: Condition[], fields?: QueryInput) => answer(positions, fields).opportunities.map((o) => o.id).sort();

it("distinguishes overlapping counts from two distinct people and backtracks in stable order", () => {
  const groups = answer([sing, improv]);
  expect(ids([sing, improv])).toEqual(["a+b", "a+c", "b+c"]);
  expect(groups.opportunities.find((o) => o.id === "a+b")?.positionTalentIds).toEqual(["b", "a"]);
  expect(ids([], { groupConditions: [sing, improv].map((condition) => ({ operator: "at_least", count: 1, condition })) }))
    .toContain("a+d");
  expect(ids([sing, improv], { includeExternal: false, platforms: ["tiktok"] })).toEqual(["a+c"]);
  expect(answer([sing, improv])).toEqual(groups);
});

it("applies full Boolean, history and exclusion filters within one position", () => {
  const positions: Condition[] = [
    { and: [trap, sing, { not: { field: "talentId", value: "a" } }] },
    { and: [tiktok, { history: { projectId: "event", scope: "descendants" } }, { or: [external, improv] }] },
  ];
  expect(ids(positions)).toEqual(["b+c"]);
  expect(ids(positions, { anchorType: "project", anchorId: "show" })).toEqual(["b+c"]);
  expect(answer(positions, { anchorType: "project", anchorId: "show" }).opportunities[0].positionTalentIds).toEqual(["b", "c"]);
  expect(ids([sing, { field: "energyLevels", value: "high" }])).toEqual([]);
});

it("leaves scoring, ranking and group ids unchanged across the cut, including open places", () => {
  for (const anchor of [{}, { anchorType: "project" as const, anchorId: "show" }, fixed]) {
    const common = { groupSize: 3, ...anchor } as const;
    const all = answer([], common).opportunities;
    const eligible = answer([sing, improv], common).opportunities;
    expect(eligible.length).toBeGreaterThan(0);
    expect(eligible.map(({ positionTalentIds, ...o }) => {
      expect(new Set(positionTalentIds).size).toBe(2);
      return o;
    })).toEqual(all.filter((o) => eligible.some((x) => x.id === o.id)));
    expect(answer([sing, improv], { ...common, limit: 1 }).opportunities).toEqual(eligible.slice(0, 1));
  }
});

it("requires new people for counts and positions, even on a new idea", () => {
  for (const resultType of ["ideas", "groups"] as const) {
    const fields = { ...fixed, resultType, groupSize: 3 } as const;
    expect(answer([sing, improv], fields).opportunities[0].positionTalentIds).toEqual(["b", "c"]);
    expect(ids([sing, improv], { ...fields, excludeTalentIds: ["b"] })).toEqual([]);
    const counted = { ...fields, groupConditions: [{ operator: "at_least" as const, count: 1, condition: sing }] };
    expect(ids([], counted)).toEqual(["a+b+c", "a+b+d"]);
    expect(ids([external], { ...counted, groupConditions: [{ operator: "exactly", count: 0, condition: sing }] })).toEqual(["a+c+d"]);
  }
});

it("separates missing criteria, overlapping pools, too few Candidates and group conflicts", () => {
  expect(answer([{ and: [sing, external] }, improv]).positionIssue).toMatchObject({
    reason: "empty", counts: [0, 2], blocked: [0], suggestion: { position: 0 },
  });
  const onlyA = { and: [sing, improv] };
  expect(answer([onlyA, tiktok, onlyA], { groupSize: 3 }).positionIssue).toMatchObject({
    reason: "overlap", counts: [1, 2, 1], blocked: [0, 2],
  });
  expect(answer([sing], { groupSize: 3, skillIds: ["sing"] }).positionIssue?.reason).toBe("pool");
  expect(answer([sing, improv], { differentDivisions: true }).positionIssue?.reason).toBe("combination");
  expect(answer([sing, improv]).positionIssue).toBeUndefined();
});

it("validates capacity, nesting, unknown identifiers and missing evidence", () => {
  const group = { resultType: "groups", ...fixed };
  for (const extra of [{ resultType: "people" }, { intent: "facts" }, { ...group, positions: [sing, improv] },
    { ...group, roleSlots: ["host"] }, { ...group, groupConditions: [{ operator: "exactly", count: 2, condition: sing }] },
    { ...group, positions: [{ or: [] }] }, { ...group, resultType: "projects" }]) {
    expect(parseQuery({ positions: [sing], ...extra }).success).toBe(false);
  }
  expect(findUnknownQueryIds(fillQueryDefaults({ positions: [{ not: { history: { projectId: "missing" } } }] }), data))
    .toContain("projectId: missing");
  const unavailable = answer([{ not: { history: { projectId: "show", types: ["brand_campaign"] } } }]);
  expect(unavailable.warnings).toEqual(["campaign_history_unavailable"]);
  expect(unavailable.positionIssue).toBeUndefined();
});
