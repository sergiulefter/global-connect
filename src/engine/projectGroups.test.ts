import { describe, expect, it } from "vitest";
import { fillQueryDefaults, type QueryInput } from "../shared/query";
import { runEngine } from "./engine";
import { testData, type TestData } from "./testData";

// A group with a Project Anchor (docs/01-architecture/engine.md): each member
// against the Project as with `people`, the members against each other as
// with `groups`. Worked example 3 comes first, with exactly its numbers.

const TODAY = "2026-12-13";

const pairsFor = (data: TestData, input: QueryInput = {}) =>
  runEngine(
    fillQueryDefaults({ profile: "baseline", anchorType: "project", anchorId: "V0", resultType: "groups", ...input }),
    testData(data),
    TODAY,
  );

describe("worked example 3: a pair for a Project", () => {
  const data = testData({
    talents: [
      {
        id: "G1",
        genres: ["comedy"],
        segments: ["s1", "s2", "s3"],
        platforms: ["youtube", "tiktok"],
        skills: ["k1"],
        roles: ["guest"],
        fee: 3000,
        isExternal: false,
      },
      {
        id: "G2",
        genres: ["comedy", "pop"],
        segments: ["s1"],
        platforms: ["tiktok"],
        skills: ["k1", "k2"],
        roles: ["host"],
        fee: 2500,
        isExternal: true,
      },
      { id: "H" },
    ],
    projects: [
      {
        id: "V0",
        type: "video_series",
        genres: ["comedy", "pop"],
        segments: ["s1", "s2"],
        platforms: ["youtube"],
        skills: ["k1", "k2"],
        openRoles: [["guest", 2]],
        talents: [["H", "host"]],
        budget: 5000,
      },
      { id: "g1", type: "film", startDate: "2025-03-01", talents: [["G1", "lead"], ["G2", "featured"]] },
      { id: "h1", type: "music_video", startDate: "2026-06-01", talents: [["G1", "lead"], ["H", "featured"]] },
      { id: "v9", type: "video_series", talents: ["G2"] },
    ],
  });
  const query = fillQueryDefaults({ profile: "baseline", anchorType: "project", anchorId: "V0", resultType: "groups" });
  const result = runEngine(query, data, TODAY);
  const [opportunity] = result.opportunities;

  it("keeps the other defaults of a Project Anchor: groups of 2, similar audience", () => {
    expect(query.groupSize).toBe(2);
    expect(query.goal).toBe("similar_audience");
  });

  it("proposes the pair G1 + G2 only: H is on the Project", () => {
    expect(result.opportunities.map((o) => o.id)).toEqual(["G1+G2"]);
    expect(opportunity.members.map((m) => m.id)).toEqual(["G1", "G2"]);
    expect(result.hidden).toEqual({ unavailable: 0, exclusivity: 0, restriction: 0 });
    expect(result.warnings).toEqual([]);
  });

  it("gives each component the points of the table", () => {
    expect(opportunity.reasons.map((r) => [r.component, r.points, r.maxPoints, r.applicable])).toEqual([
      ["audience", 15, 25, true],
      ["connection", 12, 20, true],
      ["skills", 11, 15, true],
      ["roles", 8, 15, true],
      ["genre", 8, 10, true],
      ["experience", 3, 5, true],
      ["platform", 3, 5, true],
      ["home", 3, 5, true],
    ]);
  });

  it("Opportunity Score = 63", () => {
    expect(opportunity.score).toBe(63);
  });

  it("returns the params of every Reason: what the Project has in common with at least one member", () => {
    expect(opportunity.reasons.map((r) => r.params)).toEqual([
      { goal: "similar_audience", sharedCount: 2, totalCount: 3 },
      { directPairs: 1, viaPairs: 0, unconnectedPairs: 0 },
      { matchedSkillIds: ["k1", "k2"], missingSkillIds: [] },
      { matchedRoles: ["guest"] },
      { sharedCount: 2 },
      { projectType: "video_series", withExperience: 1, total: 2, examples: [{ talentId: "G2", projectId: "v9" }] },
      { sharedPlatforms: ["youtube"] },
      { internalCount: 1, total: 2 },
    ]);
  });

  it("Fits Roles: guest; per member, G1: guest, G2: none", () => {
    expect(opportunity.fitsRoles).toEqual(["guest"]);
    expect(opportunity.memberFitsRoles).toEqual([
      { talentId: "G1", roles: ["guest"] },
      { talentId: "G2", roles: [] },
    ]);
  });

  it("Connection Paths: between the members first, then each member's way to the Team", () => {
    expect(opportunity.connectionPaths).toEqual([
      { fromId: "G1", toId: "G2", distance: 1, viaTalentId: null, projectIds: ["g1"] },
      { fromId: "G1", toId: "H", distance: 1, viaTalentId: null, projectIds: ["h1"] },
      { fromId: "G2", toId: "H", distance: 2, viaTalentId: "G1", projectIds: ["g1", "h1"] },
    ]);
  });

  it("Audience expansion: G1 brings s3; G2 brings nothing", () => {
    expect(opportunity.audienceExpansion).toEqual([
      { talentId: "G1", segmentIds: ["s3"] },
      { talentId: "G2", segmentIds: [] },
    ]);
  });

  it("Risks: over_budget (5500 > 5000); h1 links G1 with the Team, so no recent_collaboration", () => {
    expect(opportunity.risks).toEqual([
      { code: "over_budget", params: { talentIds: ["G1", "G2"], totalFee: 5500, budget: 5000 } },
    ]);
  });

  it("Unknowns: availability_not_checked", () => {
    expect(opportunity.unknowns).toEqual([{ code: "availability_not_checked", params: {} }]);
  });

  it("gives the same answer twice", () => {
    expect(runEngine(query, data, TODAY)).toEqual(result);
  });
});

describe("step 2: Candidates as for people with that Project Anchor", () => {
  const data: TestData = {
    talents: [{ id: "A" }, { id: "B" }, { id: "C" }, { id: "H" }, { id: "P" }],
    projects: [
      { id: "V0", type: "video_series", returningGuests: false, talents: [["H", "host"]] },
      { id: "e1", type: "episode", parentId: "V0", talents: ["P"] },
    ],
    restrictions: [["C", "H"]],
  };

  it("rule 1: nobody on the Project and none of its past guests; rule 8: no Restriction with the Team", () => {
    const result = pairsFor(data);
    expect(result.opportunities.map((o) => o.id)).toEqual(["A+B"]);
    expect(result.hidden).toEqual({ unavailable: 0, exclusivity: 0, restriction: 1 });
  });

  it("past guests come back when the series takes returning guests", () => {
    const projects = data.projects?.map((p) => (p.id === "V0" ? { ...p, returningGuests: true } : p));
    expect(pairsFor({ ...data, projects }).opportunities.map((o) => o.id)).toEqual(["A+B", "A+P", "B+P"]);
  });
});

describe("step 3: the drop rules of groups, on the pairs of members", () => {
  const data: TestData = {
    talents: [
      { id: "A", divisionId: "div_a" },
      { id: "B", divisionId: "div_a" },
      { id: "C", divisionId: "div_b" },
    ],
    projects: [
      { id: "V0", type: "video_series" },
      { id: "x1", talents: ["A", "B"] },
    ],
  };
  const ids = (input: QueryInput, more: TestData = {}) =>
    pairsFor({ ...data, ...more }, input).opportunities.map((o) => o.id).sort();

  it("returns every pair of Candidates when nothing drops one", () => {
    expect(ids({})).toEqual(["A+B", "A+C", "B+C"]);
  });

  it("drops a pair with a Restriction between its members", () => {
    expect(ids({}, { restrictions: [["A", "C"]] })).toEqual(["A+B", "B+C"]);
  });

  it("collaboration looks at the members, not at the Team", () => {
    expect(ids({ collaboration: "never_worked" })).toEqual(["A+C", "B+C"]);
    expect(ids({ collaboration: "worked_before" })).toEqual(["A+B"]);
  });

  it("differentDivisions drops two members of one Division", () => {
    expect(ids({ differentDivisions: true })).toEqual(["A+C", "B+C"]);
  });
});

describe("step 4: the mean over the members", () => {
  const reasonOf = (data: TestData, component: string, input: QueryInput = {}) =>
    pairsFor(data, input).opportunities[0].reasons.find((r) => r.component === component);

  it("platform: a member with no Platform counts 0.5; applicable when it applies to one member", () => {
    const project = { id: "V0", type: "video_series" as const, platforms: ["youtube" as const] };
    const one = reasonOf({ talents: [{ id: "A", platforms: ["youtube"] }, { id: "B" }], projects: [project] }, "platform");
    // mean(1, 0.5) = 0.75; round(3.75) = 4
    expect(one).toMatchObject({ points: 4, applicable: true, params: { sharedPlatforms: ["youtube"] } });
    const none = reasonOf({ talents: [{ id: "A" }, { id: "B" }], projects: [project] }, "platform");
    expect(none).toMatchObject({ points: 3, applicable: false, params: { sharedPlatforms: [] } });
  });

  it("audience: a member with no Audience Segment counts 0.5 and is an Unknown", () => {
    const [opportunity] = pairsFor({
      talents: [{ id: "A", segments: ["s1"] }, { id: "B" }],
      projects: [{ id: "V0", type: "video_series", segments: ["s1"] }],
    }).opportunities;
    // mean(1, 0.5) = 0.75; round(18.75) = 19
    expect(opportunity.reasons[0]).toMatchObject({ points: 19, applicable: true, params: { sharedCount: 1, totalCount: 1 } });
    expect(opportunity.unknowns).toContainEqual({ code: "audience_missing", params: { talentId: "B" } });
  });

  it("a part the Project does not have is not applicable, and brings nothing against it", () => {
    const [opportunity] = pairsFor({
      talents: [{ id: "A", segments: ["s1", "s2"] }, { id: "B", segments: ["s2"] }],
      projects: [{ id: "V0", type: "video_series" }],
    }).opportunities;
    expect(opportunity.reasons.filter((r) => !r.applicable).map((r) => r.component)).toEqual([
      "audience",
      "skills",
      "roles",
      "genre",
      "platform",
    ]);
    expect(opportunity.unknowns).toEqual([{ code: "availability_not_checked", params: {} }]);
    // No Target segments: what a member has that the other member does not.
    expect(opportunity.audienceExpansion).toEqual([
      { talentId: "A", segmentIds: ["s1"] },
      { talentId: "B", segmentIds: [] },
    ]);
    // No Team: no way in to show.
    expect(opportunity.connectionPaths).toEqual([
      { fromId: "A", toId: "B", distance: null, viaTalentId: null, projectIds: [] },
    ]);
  });

  it("connection is between the members: the Team does not change it", () => {
    const data: TestData = {
      talents: [{ id: "A" }, { id: "B" }, { id: "H" }],
      projects: [
        { id: "V0", type: "video_series", talents: [["H", "host"]] },
        { id: "x1", talents: ["A", "H"] },
        { id: "x2", talents: ["B", "H"] },
      ],
    };
    // H links A and B, but they have never shared a Project.
    expect(reasonOf(data, "connection")).toMatchObject({
      points: 4,
      params: { directPairs: 0, viaPairs: 1, unconnectedPairs: 0 },
    });
  });

  it("experience: the Anchor Project and its episodes do not count", () => {
    const data: TestData = {
      talents: [{ id: "A" }, { id: "B" }],
      projects: [
        { id: "V0", type: "video_series", returningGuests: true },
        { id: "e1", type: "episode", parentId: "V0", talents: ["A"] },
        { id: "e2", type: "episode", parentId: "V1", talents: ["B"] },
        { id: "V1", type: "video_series" },
      ],
    };
    expect(reasonOf(data, "experience")).toMatchObject({
      points: 3,
      params: { projectType: "video_series", withExperience: 1, total: 2 },
    });
  });
});

describe("step 5 and 6: a group of three, Risks against the Target, order", () => {
  const data: TestData = {
    talents: [
      { id: "A", reach: 80, roles: ["guest"] },
      { id: "B", reach: 500 },
      { id: "C", reach: 900, roles: ["guest", "host"] },
      { id: "D", reach: 50 },
      { id: "H" },
    ],
    brands: [{ id: "b_target" }, { id: "b_rival" }],
    projects: [
      { id: "V0", type: "video_series", brandId: "b_target", openRoles: [["guest", 3]], talents: [["H", "host"]] },
      { id: "c1", type: "brand_campaign", brandId: "b_rival", talents: ["B"] },
      { id: "c2", type: "brand_campaign", brandId: "b_rival", talents: ["C"] },
    ],
  };

  it("three members: three paths between them, then three to the Team; Fits Roles per member", () => {
    const [opportunity] = pairsFor(data, { groupSize: 3, excludeTalentIds: ["D"] }).opportunities;
    expect(opportunity.id).toBe("A+B+C");
    expect(opportunity.connectionPaths.map((p) => `${p.fromId}>${p.toId}`)).toEqual([
      "A>B",
      "A>C",
      "B>C",
      "A>H",
      "B>H",
      "C>H",
    ]);
    expect(opportunity.fitsRoles).toEqual(["guest"]);
    expect(opportunity.memberFitsRoles).toEqual([
      { talentId: "A", roles: ["guest"] },
      { talentId: "B", roles: [] },
      { talentId: "C", roles: ["guest"] },
    ]);
    // roles: mean(1, 0, 1) = 2/3; round(10) = 10
    expect(opportunity.reasons[3]).toMatchObject({ points: 10, applicable: true });
  });

  it("the Target case of brand_category_conflict is checked for each member", () => {
    const [opportunity] = pairsFor(data, { groupSize: 3, excludeTalentIds: ["D"] }).opportunities;
    // B and C worked for the same single Brand: no conflict between them, one each with the Target's Brand.
    // Reach 80 against 900 is a gap; the pair Risks are between members only.
    expect(opportunity.risks).toEqual([
      { code: "brand_category_conflict", params: { talentIds: ["B"], brandIds: ["b_target", "b_rival"], categoryId: "cat_a" } },
      { code: "brand_category_conflict", params: { talentIds: ["C"], brandIds: ["b_target", "b_rival"], categoryId: "cat_a" } },
      { code: "reach_gap", params: { talentIds: ["A", "C"] } },
    ]);
  });

  it("orders by score, then by the sum of the members' Reach, then by id, and keeps `limit`", () => {
    const result = pairsFor(data, { limit: 3 });
    // roles decides: A+C has two guests, then the pairs with one, the larger Reach first.
    expect(result.opportunities.map((o) => o.id)).toEqual(["A+C", "B+C", "C+D"]);
    expect(result.opportunities.map((o) => o.score)).toEqual([...result.opportunities.map((o) => o.score)].sort((a, b) => b - a));
  });
});

describe("what was already allowed is not touched", () => {
  const data: TestData = {
    talents: [{ id: "A", roles: ["guest"] }, { id: "B" }, { id: "H" }],
    projects: [{ id: "V0", type: "video_series", openRoles: [["guest", 1]], talents: [["H", "host"]] }],
  };

  it("only a group for a Project Anchor has memberFitsRoles", () => {
    const run = (input: QueryInput) => runEngine(fillQueryDefaults(input), testData(data), TODAY).opportunities;
    for (const opportunity of [
      ...run({ anchorType: "project", anchorId: "V0" }),
      ...run({}),
      ...run({ anchorType: "talent", anchorId: "A", resultType: "groups" }),
    ]) {
      expect(opportunity).not.toHaveProperty("memberFitsRoles");
    }
    expect(pairsFor(data).opportunities[0]).toHaveProperty("memberFitsRoles");
  });

  it("a group with a Talent Anchor still ignores the Restrictions of step 2, rule 8", () => {
    const result = runEngine(
      fillQueryDefaults({ anchorType: "talent", anchorId: "A", resultType: "groups" }),
      testData({ ...data, restrictions: [["A", "B"]] }),
      TODAY,
    );
    // The pair with the Restriction is dropped in step 3, and nobody is counted as hidden.
    expect(result.opportunities.map((o) => o.id)).toEqual(["A+H"]);
    expect(result.hidden.restriction).toBe(0);
  });
});
