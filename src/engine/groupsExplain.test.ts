import { describe, expect, it } from "vitest";
import { engineResultSchema } from "../shared/opportunity";
import { fillQueryDefaults, type QueryInput } from "../shared/query";
import { runEngine } from "./engine";
import { testData, type TestData } from "./testData";

const TODAY = "2026-12-13";

const run = (data: TestData, input: QueryInput = {}) =>
  runEngine(fillQueryDefaults(input), testData(data), TODAY);
const group = (data: TestData, input: QueryInput, id: string) => {
  const found = run(data, input).opportunities.find((o) => o.id === id);
  if (found === undefined) throw new Error(`No group ${id}`);
  return found;
};

describe("step 5 with groups: a group of 3", () => {
  const data: TestData = {
    talents: [
      { id: "tal_a", segments: ["s1", "s2"], reach: 1000, fee: 300 },
      { id: "tal_b", segments: ["s2", "s3"], reach: 50, fee: 400, divisionId: "div_b" },
      { id: "tal_c", segments: ["s2", "s4", "s5"], reach: 5000, fee: null },
      { id: "tal_d" },
    ],
    projects: [
      { id: "prj_old", startDate: "2023-05-01", talents: ["tal_a", "tal_b"] },
      { id: "prj_new", startDate: "2026-11-01", talents: ["tal_a", "tal_b"] },
      { id: "prj_1", startDate: "2024-01-01", talents: ["tal_a", "tal_d"] },
      { id: "prj_2", startDate: "2024-02-01", talents: ["tal_c", "tal_d"] },
      { id: "prj_cola", type: "brand_campaign", brandId: "brd_cola", talents: ["tal_b"] },
      { id: "prj_fizz", type: "brand_campaign", brandId: "brd_fizz", talents: ["tal_c"] },
    ],
    brands: [
      { id: "brd_cola", categoryId: "cat_drinks" },
      { id: "brd_fizz", categoryId: "cat_drinks" },
    ],
  };
  const input: QueryInput = { groupSize: 3, budget: 600 };
  const opportunity = group(data, input, "tal_a+tal_b+tal_c");

  it("has the three members ascending, in the shape of a card, and no Fits Roles", () => {
    expect(opportunity.members.map((m) => [m.id, m.divisionName, m.fee])).toEqual([
      ["tal_a", "div_a", 300],
      ["tal_b", "div_b", 400],
      ["tal_c", "div_a", null],
    ]);
    expect(opportunity.fitsRoles).toEqual([]);
  });

  it("has one Connection Path per compared pair, in the order of the pairs", () => {
    expect(opportunity.connectionPaths).toEqual([
      { fromId: "tal_a", toId: "tal_b", distance: 1, viaTalentId: null, projectIds: ["prj_new"] },
      { fromId: "tal_a", toId: "tal_c", distance: 2, viaTalentId: "tal_d", projectIds: ["prj_1", "prj_2"] },
      { fromId: "tal_b", toId: "tal_c", distance: null, viaTalentId: null, projectIds: [] },
    ]);
  });

  it("audience expansion: for each member, the segments no other member has", () => {
    expect(opportunity.audienceExpansion).toEqual([
      { talentId: "tal_a", segmentIds: ["s1"] },
      { talentId: "tal_b", segmentIds: ["s3"] },
      { talentId: "tal_c", segmentIds: ["s4", "s5"] },
    ]);
  });

  it("Risks: in table order, each pair's own", () => {
    expect(opportunity.risks).toEqual([
      { code: "over_budget", params: { talentIds: ["tal_a", "tal_b", "tal_c"], totalFee: 700, budget: 600 } },
      {
        code: "brand_category_conflict",
        params: { talentIds: ["tal_b", "tal_c"], brandIds: ["brd_cola", "brd_fizz"], categoryId: "cat_drinks" },
      },
      { code: "reach_gap", params: { talentIds: ["tal_a", "tal_b"] } },
      { code: "reach_gap", params: { talentIds: ["tal_b", "tal_c"] } },
      { code: "recent_collaboration", params: { talentIds: ["tal_a", "tal_b"], projectId: "prj_new" } },
    ]);
  });

  it("Unknowns: a member's missing Fee when there is a budget, and the period", () => {
    expect(opportunity.unknowns).toEqual([
      { code: "fee_missing", params: { talentId: "tal_c" } },
      { code: "availability_not_checked", params: {} },
    ]);
  });

  it("names every member with no Audience Segment, once", () => {
    expect(group(data, { groupSize: 3 }, "tal_a+tal_b+tal_d").unknowns).toEqual([
      { code: "audience_missing", params: { talentId: "tal_d" } },
      { code: "availability_not_checked", params: {} },
    ]);
  });

  it("without a budget there is no over_budget and no fee_missing; with a period, no availability Unknown", () => {
    const quiet = group(
      data,
      { groupSize: 3, periodStart: "2027-01-01", periodEnd: "2027-01-31" },
      "tal_a+tal_b+tal_c",
    );
    expect(quiet.risks.map((r) => r.code)).not.toContain("over_budget");
    expect(quiet.unknowns).toEqual([]);
  });

  it("the score is the sum of the eight Reasons", () => {
    expect(opportunity.reasons).toHaveLength(8);
    expect(opportunity.score).toBe(opportunity.reasons.reduce((sum, r) => sum + r.points, 0));
  });
});

describe("step 5 with groups: a Talent Anchor", () => {
  const data: TestData = {
    talents: [
      { id: "tal_anchor", fee: null, reach: 10 },
      { id: "tal_b", segments: ["s1"], fee: 500, reach: 1000 },
      { id: "tal_c", segments: ["s2"], fee: 200 },
    ],
  };
  const input: QueryInput = { anchorType: "talent", anchorId: "tal_anchor", resultType: "groups", groupSize: 3 };

  it("the Anchor's Fee is not part of the sum and is never missing", () => {
    const tight = group(data, { ...input, budget: 600 }, "tal_anchor+tal_b+tal_c");
    expect(tight.risks).toContainEqual({
      code: "over_budget",
      params: { talentIds: ["tal_b", "tal_c"], totalFee: 700, budget: 600 },
    });
    expect(tight.unknowns.filter((u) => u.code === "fee_missing")).toEqual([]);
  });

  it("the Anchor is a member like the others for pairs: Risks, paths and audience_missing", () => {
    const opportunity = group(data, input, "tal_anchor+tal_b+tal_c");
    expect(opportunity.risks).toEqual([{ code: "reach_gap", params: { talentIds: ["tal_anchor", "tal_b"] } }]);
    expect(opportunity.connectionPaths.map((p) => [p.fromId, p.toId])).toEqual([
      ["tal_anchor", "tal_b"],
      ["tal_anchor", "tal_c"],
      ["tal_b", "tal_c"],
    ]);
    expect(opportunity.unknowns).toEqual([
      { code: "audience_missing", params: { talentId: "tal_anchor" } },
      { code: "availability_not_checked", params: {} },
    ]);
  });
});

describe("groups: the Engine stays pure", () => {
  const data: TestData = {
    talents: [
      { id: "tal_a", segments: ["s1"], genres: ["pop"], platforms: ["youtube"] },
      { id: "tal_b", segments: ["s1", "s2"], genres: ["pop", "rock"], isExternal: true },
      { id: "tal_c", segments: ["s3"], platforms: ["tiktok"], divisionId: "div_b" },
      { id: "tal_d", genres: ["rock"], divisionId: "div_c" },
    ],
    projects: [
      { id: "prj_1", talents: ["tal_a", "tal_b"] },
      { id: "prj_2", talents: ["tal_b", "tal_c"] },
    ],
  };
  const input: QueryInput = { groupSize: 3, projectType: "song", budget: 100 };

  it("gives identical output for the same input, run twice", () => {
    const first = run(data, input);
    expect(first.opportunities).toHaveLength(4);
    expect(JSON.stringify(run(data, input))).toBe(JSON.stringify(first));
  });

  it("does not depend on the order of the rows in Active Data", () => {
    const activeData = testData(data);
    const reversed = Object.fromEntries(
      Object.entries(activeData).map(([table, rows]) => [table, [...rows].reverse()]),
    ) as typeof activeData;
    const query = fillQueryDefaults(input);
    expect(runEngine(query, reversed, TODAY)).toEqual(runEngine(query, activeData, TODAY));
  });

  it("returns an answer of the shared shape", () => {
    expect(() => engineResultSchema.parse(run(data, input))).not.toThrow();
  });
});
