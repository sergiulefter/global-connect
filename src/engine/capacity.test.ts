import { expect, it } from "vitest";
import { engineResultSchema } from "../shared/opportunity";
import { fillQueryDefaults, parseQuery, type QueryInput } from "../shared/query";
import { runEngine } from "./engine";
import { testData, type TestProject, type TestTalent } from "./testData";

const today = "2026-12-17";
const group = { anchorType: "project", anchorId: "p", resultType: "groups" } as const;
const talents: TestTalent[] = [
  { id: "a", roles: ["guest"], reach: 300 },
  { id: "b", roles: ["guest"], reach: 200 },
  { id: "c", roles: ["host"], reach: 100 },
];
function search(openRoles: TestProject["openRoles"], changes: QueryInput = {}, pool = talents) {
  const data = testData({ talents: pool, projects: [{ id: "p", type: "video_series", status: "active", openRoles }] });
  const query = fillQueryDefaults({ ...group, ...changes });
  return engineResultSchema.parse(runEngine(query, data, today));
}

it("keeps individual alternatives independent and does not change scoring", () => {
  const roles = [["guest", 1]] satisfies TestProject["openRoles"];
  const options = search(roles, { resultType: "people" });
  expect(options.opportunities.map((o) => o.capacityWarning)).toEqual([undefined, undefined, "unmatched"]);
  const strict = search(roles, { resultType: "people", simultaneous: true });
  expect(strict.opportunities).toEqual(options.opportunities.slice(0, 2));
  expect(parseQuery({ resultType: "people", simultaneous: true }).success).toBe(false);
  expect(parseQuery({ ...group, simultaneous: "yes" }).success).toBe(false);
});

it("checks capacity before the cut and finds a lower ranked feasible pair", () => {
  const roles = [["guest", 1], ["host", 1]] satisfies TestProject["openRoles"];
  const explore = search(roles);
  expect(explore.opportunities[0]).toMatchObject({ id: "a+b", capacityWarning: "alternatives" });
  const strict = search(roles, { simultaneous: true, limit: 1 });
  expect(strict.opportunities).toEqual([explore.opportunities[1]]);
  expect(strict.opportunities[0].assignments).toEqual([{ talentId: "a", role: "guest" }, { talentId: "c", role: "host" }]);
});

it("reports missing slots by Role even when the total count is sufficient", () => {
  const strict = search([["guest", 1], ["host", 2]], { simultaneous: true, roleSlots: ["guest", "guest"] });
  expect(strict.opportunities).toEqual([]);
  expect(strict.capacity).toMatchObject({ blocked: true, missing: [{ role: "guest", count: 1 }] });
  expect(strict.positionIssue).toBeUndefined();
  expect(search([["guest", 2]], { simultaneous: true, roleSlots: ["guest", "guest"] }).opportunities).toHaveLength(1);
  expect(search([["guest", 2]], { simultaneous: true, groupSize: 3, roleSlots: ["guest"] }).opportunities).toHaveLength(0);
});

it("backtracks across positions and openings, respecting nested Roles and remaining members", () => {
  const pool: TestTalent[] = [
    { id: "a", roles: ["host", "guest"], skills: ["sing"] },
    { id: "b", roles: ["guest"], skills: ["sing"] },
  ];
  const roles = [["guest", 1], ["host", 1]] satisfies TestProject["openRoles"];
  const guest = { field: "roles", value: "guest" } as const;
  const sings = { field: "skillIds", value: "sing" } as const;
  const options = { simultaneous: true, positions: [{ and: [sings, guest] }] };
  const [fit] = search(roles, options, pool).opportunities;
  expect(fit.positionTalentIds).toEqual(["b"]);
  expect(fit.assignments).toEqual([{ talentId: "b", role: "guest" }, { talentId: "a", role: "host" }]);
  expect(search(roles, options, [pool[0], { ...pool[1], skills: [] }]).opportunities).toEqual([]);
  expect(search(roles, { ...options, roles: ["guest"] }, pool).opportunities).toEqual([]);
  expect(search(roles, { ...options, positions: [{ or: [guest, sings] }] }, pool).opportunities[0].positionTalentIds).toEqual(["a"]);
  expect(search(roles, { ...options, positions: [{ not: guest }] }, pool).opportunities).toEqual([]);
});

it("treats missing data as unknown in both directions and never confirms those openings", () => {
  const fixed: QueryInput = { anchorType: "talent", anchorId: "a", resultType: "projects", additionalTalentIds: ["b"] };
  for (const q of [group, fixed]) {
    expect(search([], q).opportunities[0].capacityWarning).toBe("unknown");
    expect(search([], { ...q, simultaneous: true }).opportunities).toEqual([]);
    expect(search([["guest", 2]], q).opportunities[0].assignments).toHaveLength(2);
  }
  expect(search([], { ...fixed, simultaneous: true }).capacity).toEqual({ kind: "projects", unknown: 1, incompatible: 0 });
  expect(search([["guest", 1]], fixed).capacity).toEqual({ kind: "projects", unknown: 0, incompatible: 1 });
});

it("does not blame capacity when other group constraints already exclude every combination", () => {
  const result = search([["guest", 1]], { simultaneous: true, collaboration: "worked_before" });
  expect(result.opportunities).toEqual([]);
  expect(result.capacity).toMatchObject({ blocked: false });
});
