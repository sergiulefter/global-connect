import { expect, it } from "vitest";
import type { Condition } from "../shared/condition";
import { findUnknownQueryIds, fillQueryDefaults, parseQuery, type QueryInput } from "../shared/query";
import { runEngine } from "./engine";
import { indexData } from "./indexData";
import { testData } from "./testData";
import { hasExperience } from "./experience";

const today = "2026-12-13";
const data = testData({
  talents: [
    { id: "a", roles: ["lead", "host"], skills: ["rap"], unavailable: [[today, today]] },
    { id: "b", roles: ["host"], skills: ["sing"] },
    { id: "c", roles: ["producer"] },
    { id: "d", roles: ["lead"] },
  ],
  projects: [
    { id: "series", type: "video_series", talents: [["c", "host"]] },
    { id: "season", type: "live_show", parentId: "series", talents: ["c"] },
    { id: "episode", type: "episode", parentId: "season", talents: [["a", "guest"], "b"] },
    { id: "duet", type: "song", startDate: today, talents: [["a", "lead"], ["c", "featured"], ["b", "producer"]] },
    { id: "active", type: "film", status: "active", talents: ["b", "c"] },
    { id: "future", type: "song", startDate: "2027-01-01", talents: ["c", "d"] },
    { id: "proposed", type: "film", status: "proposed", talents: ["d", "a"] },
    { id: "bill", type: "festival", talents: ["a", "b", "d"] },
  ],
});
const run = (input: QueryInput) => runEngine(fillQueryDefaults(input), data, today);
const facts = (condition: Condition) => run({ intent: "facts", condition }).facts!.map((f) => f.talentId);
const index = indexData(data, today);

it("distinguishes actual work, announced credits, a lineup and a separate direct credit", () => {
  expect([...index.collaboratorsOf("d")]).toEqual([]);
  expect(index.sharedProjects("a", "b")).toEqual(["duet", "episode"]);
  expect(index.sharedProjects("b", "c")).toContain("active");
  expect(facts({ history: { withTalentId: "a", link: "lineup" } })).toEqual(["b", "d"]);
  expect(facts({ history: { withTalentId: "a", link: "direct" } })).toEqual(["b", "c"]);
  expect(facts({ history: { types: ["film"], from: today } })).toEqual(["b", "c"]);
  expect(hasExperience("d", "film", null, index)).toBe(false);
  expect(run({ anchorType: "talent", anchorId: "a", collaboration: "worked_before" }).opportunities.map((o) => o.id)).not.toContain("d");
});

it("uses the full subtree for guest exclusions, experience and scoped counts", () => {
  expect(facts({ history: { projectId: "series", scope: "descendants", roles: ["guest"] } })).toEqual(["a", "b", "c"]);
  expect(facts({ history: { projectId: "series", min: 2, max: 2 } })).toEqual(["c"]);
  expect(hasExperience("a", "video_series", null, index)).toBe(true);
  expect(hasExperience("a", "video_series", "series", index)).toBe(false);
  expect(run({ anchorType: "project", anchorId: "series" }).opportunities.map((o) => o.id)).toEqual(["d"]);
});

it("keeps all predicates on the same recorded credit and includes both date endpoints", () => {
  expect(facts({ history: { types: ["song"], roles: ["guest"] } })).toEqual([]);
  expect(facts({ history: { types: ["song"], from: today, to: today, withTalentId: "a",
    roles: ["lead", "featured"], withRoles: ["lead", "featured"] } })).toEqual(["c"]);
  expect(facts({ history: { types: ["song"], max: 0 } })).toEqual(["d"]);
  expect(facts({ and: [
    { or: [{ field: "skillIds", value: "rap" }, { field: "skillIds", value: "sing" }] },
    { not: { history: { types: ["film"] } } },
  ] })).toEqual(["a"]);
  expect(facts({ not: { field: "energyLevels", value: "high" } })).toEqual([]);
});

it("assigns slots to different members, backtracking and excluding a Talent Anchor", () => {
  const request = { resultType: "groups", roleSlots: ["host", "lead"] } satisfies QueryInput;
  for (const anchor of [{}, { anchorType: "project" as const, anchorId: "season" }]) {
    const groups = run({ ...request, ...anchor }).opportunities;
    expect(groups.find((g) => g.id === "a+b")?.assignments).toEqual([{ talentId: "b", role: "host" }, { talentId: "a", role: "lead" }]);
    expect(groups.find((g) => g.id === "a+c")).toBeUndefined();
  }
  const anchored = run({ ...request, groupSize: 3, anchorType: "talent", anchorId: "a" });
  expect(anchored.opportunities.map((o) => o.assignments)).toEqual([
    [{ talentId: "b", role: "host" }, { talentId: "d", role: "lead" }],
  ]);
  expect(run({ groupSize: 3, roleSlots: ["host", "lead", "producer"] }).opportunities[0].assignments).toHaveLength(3);
});

it("blocks unavailable evidence and validates nested IDs, dates, depth and bounds", () => {
  expect(run({ intent: "facts", unverified: ["campaigns"] }).facts).toBeUndefined();
  expect(run({ resultType: "people", unverified: ["criteria"] }).opportunities).toEqual([]);
  for (const history of [{ min: 2, max: 1 }, { from: today, to: "2025-01-01" }, { withRoles: ["lead"] }, { scope: "tree" }]) {
    expect(parseQuery({ condition: { history } }).success).toBe(false);
  }
  let condition: Condition = { history: { projectId: "unknown" } };
  for (let i = 0; i < 5; i++) condition = { not: condition };
  expect(parseQuery({ condition }).success).toBe(true);
  expect(findUnknownQueryIds(fillQueryDefaults({ condition }), data)).toContain("projectId: unknown");
  expect(parseQuery({ condition: { not: condition } }).success).toBe(false);
});

it("uses the same 100 points during ranking and explanation for each profile and group size", () => {
  for (const profile of ["baseline", "marketing", "music", "entertainment"] as const) {
    for (const input of [{ resultType: "people" as const }, { groupSize: 3 as const }, { resultType: "groups" as const, anchorType: "project" as const, anchorId: "season" }]) {
      const result = run({ ...input, profile });
      expect(result.opportunities.length).toBeGreaterThan(0);
      for (const o of result.opportunities) {
        expect(o.reasons.reduce((sum, r) => sum + r.maxPoints, 0)).toBe(100);
        expect(o.reasons.reduce((sum, r) => sum + r.points, 0)).toBe(o.score);
      }
    }
  }
});
