import { describe, expect, it } from "vitest";
import { fillQueryDefaults, type QueryInput } from "../shared/query";
import { runEngine } from "./engine";
import { combinations, pairsOf } from "./groups";
import { testData, type TestData } from "./testData";

const TODAY = "2026-12-13";

const run = (data: TestData, input: QueryInput = {}) =>
  runEngine(fillQueryDefaults(input), testData(data), TODAY);
const idsOf = (data: TestData, input: QueryInput = {}) =>
  run(data, input)
    .opportunities.map((o) => o.id)
    .sort();
const talents = (...ids: string[]) => ids.map((id) => ({ id }));

describe("step 3 with groups: which groups exist", () => {
  const four: TestData = { talents: talents("tal_a", "tal_b", "tal_c", "tal_d") };

  it("combinations and compared pairs come in the order of the ids", () => {
    expect(combinations(["a", "b", "c"], 2)).toEqual([["a", "b"], ["a", "c"], ["b", "c"]]);
    expect(combinations(["a", "b"], 3)).toEqual([]);
    expect(pairsOf(["a", "b", "c"])).toEqual([["a", "b"], ["a", "c"], ["b", "c"]]);
  });

  it("without an Anchor: every combination of groupSize Candidates", () => {
    expect(idsOf(four)).toEqual(["tal_a+tal_b", "tal_a+tal_c", "tal_a+tal_d", "tal_b+tal_c", "tal_b+tal_d", "tal_c+tal_d"]);
    expect(idsOf(four, { groupSize: 3 })).toEqual([
      "tal_a+tal_b+tal_c",
      "tal_a+tal_b+tal_d",
      "tal_a+tal_c+tal_d",
      "tal_b+tal_c+tal_d",
    ]);
  });

  it("returns nothing when there are fewer Candidates than the group needs", () => {
    expect(run({ talents: talents("tal_a", "tal_b") }, { groupSize: 3 }).opportunities).toEqual([]);
  });

  it("with a Talent Anchor: the Anchor plus every combination of groupSize - 1 Candidates", () => {
    const anchor: QueryInput = { anchorType: "talent", anchorId: "tal_c", resultType: "groups" };
    expect(idsOf(four, anchor)).toEqual(["tal_a+tal_c", "tal_b+tal_c", "tal_c+tal_d"]);
    expect(idsOf(four, { ...anchor, groupSize: 3 })).toEqual([
      "tal_a+tal_b+tal_c",
      "tal_a+tal_c+tal_d",
      "tal_b+tal_c+tal_d",
    ]);
  });

  it("lists the members ascending by id, wherever the Anchor falls", () => {
    const [group] = run(four, { anchorType: "talent", anchorId: "tal_c", resultType: "groups", limit: 1 }).opportunities;
    expect(group.id).toBe("tal_a+tal_c");
    expect(group.members.map((m) => m.id)).toEqual(["tal_a", "tal_c"]);
  });

  it("the list filters and step 2 apply to the Candidates, not to a Talent Anchor", () => {
    const data: TestData = {
      talents: [
        { id: "tal_a", type: "actor" },
        { id: "tal_b", type: "singer", isExternal: true },
        { id: "tal_c", type: "actor" },
        { id: "tal_d", type: "actor", isExternal: true },
      ],
    };
    const anchor: QueryInput = { anchorType: "talent", anchorId: "tal_b", resultType: "groups" };
    expect(idsOf(data, { ...anchor, talentTypes: ["actor"], includeExternal: false })).toEqual([
      "tal_a+tal_b",
      "tal_b+tal_c",
    ]);
    expect(idsOf(data, { talentTypes: ["actor"], excludeTalentIds: ["tal_c"] })).toEqual(["tal_a+tal_d"]);
  });

  it("a Talent who is unavailable in the period is in no group, and is counted", () => {
    const data: TestData = {
      talents: [{ id: "tal_a" }, { id: "tal_b", unavailable: [["2027-01-10", "2027-01-20"]] }, { id: "tal_c" }],
    };
    const result = run(data, { periodStart: "2027-01-01", periodEnd: "2027-01-31" });
    expect(result.opportunities.map((o) => o.id)).toEqual(["tal_a+tal_c"]);
    expect(result.hidden).toEqual({ unavailable: 1, exclusivity: 0, restriction: 0 });
  });

  it("an unavailable Talent Anchor gives no groups and the warning", () => {
    const data: TestData = {
      talents: [{ id: "tal_a", unavailable: [["2027-01-10", "2027-01-20"]] }, { id: "tal_b" }],
    };
    const result = run(data, {
      anchorType: "talent",
      anchorId: "tal_a",
      resultType: "groups",
      periodStart: "2027-01-01",
      periodEnd: "2027-01-31",
    });
    expect(result).toEqual({
      opportunities: [],
      hidden: { unavailable: 0, exclusivity: 0, restriction: 0 },
      warnings: ["anchor_unavailable"],
    });
  });
});

describe("step 3 with groups: the drop rules", () => {
  const data: TestData = {
    talents: [
      { id: "tal_a", divisionId: "div_music" },
      { id: "tal_b", divisionId: "div_music" },
      { id: "tal_c", divisionId: "div_video" },
      { id: "tal_d", divisionId: "div_live" },
    ],
    projects: [{ id: "prj_1", talents: ["tal_a", "tal_c"] }],
    restrictions: [["tal_d", "tal_b"]],
  };

  it("rule 1: a group with a Restriction between any two members is dropped", () => {
    expect(idsOf(data)).toEqual(["tal_a+tal_b", "tal_a+tal_c", "tal_a+tal_d", "tal_b+tal_c", "tal_c+tal_d"]);
    expect(idsOf(data, { groupSize: 3 })).toEqual(["tal_a+tal_b+tal_c", "tal_a+tal_c+tal_d"]);
  });

  it("rule 1 is not a removal of step 2: nothing is counted as hidden", () => {
    const anchor: QueryInput = { anchorType: "talent", anchorId: "tal_b", resultType: "groups" };
    const result = run(data, anchor);
    expect(result.opportunities.map((o) => o.id).sort()).toEqual(["tal_a+tal_b", "tal_b+tal_c"]);
    expect(result.hidden.restriction).toBe(0);
  });

  it("rule 2: never_worked drops a group in which any pair shares a Project", () => {
    expect(idsOf(data, { collaboration: "never_worked" })).toEqual([
      "tal_a+tal_b",
      "tal_a+tal_d",
      "tal_b+tal_c",
      "tal_c+tal_d",
    ]);
    // Of the two groups of three without a Restriction, both hold the pair tal_a + tal_c.
    expect(idsOf(data, { collaboration: "never_worked", groupSize: 3 })).toEqual([]);
  });

  it("rule 3: worked_before drops a group in which no pair shares a Project", () => {
    expect(idsOf(data, { collaboration: "worked_before" })).toEqual(["tal_a+tal_c"]);
    // One pair that worked together is enough for a group of three.
    expect(idsOf(data, { collaboration: "worked_before", groupSize: 3 })).toEqual([
      "tal_a+tal_b+tal_c",
      "tal_a+tal_c+tal_d",
    ]);
  });

  it("rule 4: differentDivisions drops a group in which two members share a Division", () => {
    expect(idsOf(data, { differentDivisions: true })).toEqual(["tal_a+tal_c", "tal_a+tal_d", "tal_b+tal_c", "tal_c+tal_d"]);
    expect(idsOf(data, { differentDivisions: true, groupSize: 3 })).toEqual(["tal_a+tal_c+tal_d"]);
  });

  it("the rules also hold for the pairs with a Talent Anchor", () => {
    const anchor: QueryInput = { anchorType: "talent", anchorId: "tal_a", resultType: "groups" };
    expect(idsOf(data, { ...anchor, collaboration: "never_worked" })).toEqual(["tal_a+tal_b", "tal_a+tal_d"]);
    expect(idsOf(data, { ...anchor, collaboration: "worked_before" })).toEqual(["tal_a+tal_c"]);
    expect(idsOf(data, { ...anchor, differentDivisions: true })).toEqual(["tal_a+tal_c", "tal_a+tal_d"]);
  });
});

describe("step 6 with groups: order and cut", () => {
  // Nothing applies but connection (0.2) and home: 13 + 4 + 8 + 8 + 5 + 3 + 3 + 5 = 49.
  // tal_x is External, so a group with it has 3 `home` points instead of 5.
  const data: TestData = {
    talents: [{ id: "tal_c" }, { id: "tal_a" }, { id: "tal_x", isExternal: true }, { id: "tal_b" }],
  };

  it("sorts by score descending, then by id ascending", () => {
    const result = run(data);
    expect(result.opportunities.map((o) => [o.id, o.score])).toEqual([
      ["tal_a+tal_b", 49],
      ["tal_a+tal_c", 49],
      ["tal_b+tal_c", 49],
      ["tal_a+tal_x", 47],
      ["tal_b+tal_x", 47],
      ["tal_c+tal_x", 47],
    ]);
  });

  it("with the same score, the group with the larger sum of Reach comes first; an unknown Reach counts as 0", () => {
    const withReach: TestData = {
      talents: [{ id: "tal_c", reach: 700 }, { id: "tal_a" }, { id: "tal_x", isExternal: true, reach: 5000 }, { id: "tal_b", reach: 200 }],
    };
    expect(run(withReach).opportunities.map((o) => [o.id, o.score])).toEqual([
      ["tal_b+tal_c", 49],
      ["tal_a+tal_c", 49],
      ["tal_a+tal_b", 49],
      ["tal_c+tal_x", 47],
      ["tal_b+tal_x", 47],
      ["tal_a+tal_x", 47],
    ]);
  });

  it("keeps the first `limit`", () => {
    expect(run(data, { limit: 4 }).opportunities.map((o) => o.id)).toEqual([
      "tal_a+tal_b",
      "tal_a+tal_c",
      "tal_b+tal_c",
      "tal_a+tal_x",
    ]);
  });
});
