import { expect, it } from "vitest";
import { engineResultSchema } from "../shared/opportunity";
import { fillQueryDefaults, parseQuery, type QueryInput } from "../shared/query";
import { runEngine } from "./engine";
import { testData, type TestData } from "./testData";

const today = "2026-12-13";
const fixed = { anchorType: "talent", anchorId: "tal_x", resultType: "projects" } as const;
const open = { id: "prj_open", status: "active", type: "video_series" } as const;
const input: TestData = {
  talents: [{ id: "tal_x", roles: ["guest", "host"], fee: 100 }, { id: "tal_y" }],
  projects: [{ ...open, openRoles: [["guest", 1]], budget: 50, talents: ["tal_y"] }],
};
const search = (data: TestData, patch: QueryInput = {}) =>
  engineResultSchema.parse(runEngine(fillQueryDefaults({ ...fixed, ...patch }), testData(data), today));

it("requires a single ranked Talent and uses the forward Project score and Risks", () => {
  for (const patch of [{ anchorType: null }, { anchorType: "project" }, { intent: "facts" }, { differentDivisions: true }]) {
    expect(parseQuery({ ...fixed, ...patch }).success).toBe(false);
  }
  const [fit] = search(input).opportunities;
  const forward = runEngine(fillQueryDefaults({ anchorType: "project", anchorId: open.id }), testData(input), today);
  expect(fit).toEqual({ ...forward.opportunities[0], id: open.id, project: {
    ...open, title: open.id, profile: "entertainment",
  } });
  expect(fit.risks.some((r) => r.code === "over_budget")).toBe(true);
  expect(search(input, { budget: 100 }).opportunities[0].risks).toEqual([]);
});

it("tests the fixed Talent before the limit and breaks equal Project scores by id", () => {
  const data = { talents: [{ id: "tal_x" }, ...Array.from({ length: 15 }, (_, i) => ({ id: "tal_" + i, reach: 100 }))],
    projects: [open, { ...open, id: "prj_a", status: "proposed" as const }] };
  expect(search(data, { limit: 1 }).opportunities[0].id).toBe("prj_a");
  expect(search(data)).toEqual(search(data));
});

it("removes finished Projects, own credits, incompatible Roles and past guests", () => {
  const data: TestData = { ...input, projects: [
    { ...open, returningGuests: false },
    { id: "prj_ep", type: "episode", parentId: open.id, talents: ["tal_x"] },
    { ...open, id: "prj_own", talents: ["tal_x"] },
    { ...open, id: "prj_role", openRoles: [["director", 1]] },
    { ...open, id: "prj_any" },
    { id: "prj_done", status: "finished" },
  ] };
  expect(search(data).opportunities.map((o) => o.id)).toEqual(["prj_any"]);
  expect(search(data, { roles: ["guest"] }).opportunities).toEqual([]);
  expect(search(input, { roles: ["host"] }).opportunities).toEqual([]);
  expect(search(input, { projectType: "festival" }).opportunities).toEqual([]);
});

it("honours period boundaries, External, Restriction and Exclusivity only for the fixed Talent", () => {
  const period = { periodStart: "2027-01-01", periodEnd: "2027-01-31" };
  expect(search({ ...input, talents: [{ id: "tal_x", unavailable: [["2027-01-31", "2027-02-01"]] }] }, period)
    .warnings).toEqual(["anchor_unavailable"]);
  expect(search({ ...input, projects: [{ ...open, startDate: "2027-02-01" }] }, period).opportunities).toEqual([]);
  expect(search({ ...input, talents: [{ id: "tal_x", isExternal: true, roles: ["guest"] }, { id: "tal_y" }] },
    { includeExternal: false }).opportunities).toEqual([]);
  expect(search({ ...input, restrictions: [["tal_x", "tal_y"]] }).hidden.restriction).toBe(1);
  expect(search({ brands: [{ id: "brd_a" }, { id: "brd_b" }],
    talents: [{ id: "tal_x", exclusive: [["brd_a", "2027-01-01", "2027-02-01"]] }],
    projects: [{ ...open, type: "brand_campaign", brandId: "brd_b" }] }, period).hidden.exclusivity).toBe(1);
});
