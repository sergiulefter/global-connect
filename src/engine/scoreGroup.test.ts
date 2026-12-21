import { describe, expect, it } from "vitest";
import type { Component, Reason } from "../shared/opportunity";
import { fillQueryDefaults, type QueryInput } from "../shared/query";
import { pairsOf } from "./groups";
import { indexData } from "./indexData";
import { pairTable } from "./pairs";
import { groupPoints, groupReasons } from "./scoreGroup";
import { buildTarget } from "./target";
import { testData, type TestData } from "./testData";

/** The Reasons of the group made of all the Talents named, by component. */
function reasonsOf(data: TestData, input: QueryInput = {}, memberIds = ["tal_a", "tal_b", "tal_c"]) {
  const index = indexData(testData(data));
  const query = fillQueryDefaults({ profile: "baseline", ...input });
  const target = buildTarget(query, index);
  const table = pairTable(target, query, index);
  const pairs = pairsOf(memberIds).map(([a, b]) => table(a, b));
  const reasons = groupReasons(memberIds, pairs, target, query, index);
  const of = <C extends Component>(component: C) =>
    reasons.find((r): r is Extract<Reason, { component: C }> => r.component === component)!;
  return { reasons, of, points: groupPoints(pairs) };
}

const three = (a: object, b: object, c: object): TestData => ({
  talents: [
    { id: "tal_a", ...a },
    { id: "tal_b", ...b },
    { id: "tal_c", ...c },
  ],
});

describe("a group's score: the mean over the compared pairs", () => {
  it("connection: distances 1, 2 and none give (0.6 + 1 + 0.2) / 3 = 0.6, so 12 points", () => {
    const { of } = reasonsOf({
      talents: [{ id: "tal_a" }, { id: "tal_b" }, { id: "tal_c" }, { id: "tal_d" }, { id: "tal_e" }],
      projects: [
        { id: "prj_1", talents: ["tal_a", "tal_b"] },
        { id: "prj_2", talents: ["tal_a", "tal_d"] },
        { id: "prj_3", talents: ["tal_c", "tal_d"] },
        { id: "prj_4", talents: ["tal_c", "tal_e"] },
      ],
    });
    expect(of("connection")).toEqual({
      component: "connection",
      points: 12,
      maxPoints: 20,
      applicable: true,
      params: { directPairs: 1, viaPairs: 1, unconnectedPairs: 1 },
    });
  });

  it("audience: over the whole group for the sentence, per pair for the points", () => {
    // J: a-b 1/3, a-c 1/3, b-c 1/3; similar_audience; 25 x 1/3 = 8.33.
    const { of } = reasonsOf(
      three({ segments: ["s1", "s2"] }, { segments: ["s2", "s3"] }, { segments: ["s1", "s3"] }),
      { goal: "similar_audience" },
    );
    expect(of("audience").points).toBe(8);
    expect(of("audience").params).toEqual({ goal: "similar_audience", sharedCount: 0, totalCount: 3 });
  });

  it("a pair the component does not apply to counts 0.5 in the mean", () => {
    // tal_c has no Audience Segment: a-b is 1 (nothing shared, new_audience), a-c and b-c count 0.5.
    const { of } = reasonsOf(three({ segments: ["s1"] }, { segments: ["s2"] }, {}), { goal: "new_audience" });
    // 25 x 2/3 = 16.67
    expect([of("audience").points, of("audience").applicable]).toEqual([17, true]);
  });

  it("a component that applies to no pair is not applicable and counts half", () => {
    const { of } = reasonsOf(three({ segments: ["s1"] }, {}, {}));
    expect([of("audience").points, of("audience").applicable]).toEqual([13, false]);
    expect([of("genre").points, of("genre").applicable]).toEqual([5, false]);
    expect([of("platform").points, of("platform").applicable]).toEqual([3, false]);
    expect([of("experience").points, of("experience").applicable]).toEqual([3, false]);
  });

  it("genre: sharedCount is the Genres common to all members; a member with no Genre leaves none", () => {
    const { of } = reasonsOf(three({ genres: ["pop", "dance"] }, { genres: ["pop"] }, { genres: ["pop", "rock"] }));
    // a-b 1, a-c 1, b-c 1
    expect([of("genre").points, of("genre").params]).toEqual([10, { sharedCount: 1 }]);
    const mixed = reasonsOf(three({ genres: ["pop", "dance"] }, { genres: ["pop"] }, {}));
    // a-b 1, the other two 0.5: 10 x 2/3 = 6.67
    expect([mixed.of("genre").points, mixed.of("genre").applicable, mixed.of("genre").params]).toEqual([
      7,
      true,
      { sharedCount: 0 },
    ]);
  });

  it("platform: the Platforms all members share", () => {
    const { of } = reasonsOf(
      three({ platforms: ["youtube", "tiktok"] }, { platforms: ["tiktok", "youtube"] }, { platforms: ["youtube"] }),
    );
    expect([of("platform").points, of("platform").params]).toEqual([5, { sharedPlatforms: ["youtube"] }]);
    // a-b 1, a-c 0.3, b-c 0.3: 5 x 1.6/3 = 2.67
    const apart = reasonsOf(three({ platforms: ["youtube"] }, { platforms: ["youtube"] }, { platforms: ["tiktok"] }));
    expect([apart.of("platform").points, apart.of("platform").params]).toEqual([3, { sharedPlatforms: [] }]);
  });

  it("experience: the members with a Project of that type; a pair with one of two rounds half up", () => {
    const data: TestData = {
      ...three({}, {}, {}),
      projects: [{ id: "prj_film", type: "film", talents: ["tal_a"] }],
    };
    // a-b 0.5, a-c 0.5, b-c 0: 5 x 1/3 = 1.67
    expect(reasonsOf(data, { projectType: "film" }).of("experience")).toEqual({
      component: "experience",
      points: 2,
      maxPoints: 5,
      applicable: true,
      params: { projectType: "film", withExperience: 1, total: 3, examples: [{ talentId: "tal_a", projectId: "prj_film" }] },
    });
    // The pair alone: 5 x 0.5 = 2.5, rounded half up.
    expect(reasonsOf(data, { projectType: "film" }, ["tal_a", "tal_b"]).of("experience").points).toBe(3);
  });

  it("home: one External of three gives 2/3, so 3 points", () => {
    const { of } = reasonsOf(three({}, {}, { isExternal: true }));
    expect([of("home").points, of("home").applicable, of("home").params]).toEqual([
      3,
      true,
      { internalCount: 2, total: 3 },
    ]);
  });

  it("skills and roles are never applicable: 8 points each and nothing to say", () => {
    const { of } = reasonsOf(three({ skills: ["k1"], roles: ["guest"] }, { skills: ["k1"] }, {}));
    expect(of("skills")).toEqual({
      component: "skills",
      points: 8,
      maxPoints: 15,
      applicable: false,
      params: { matchedSkillIds: [], missingSkillIds: [] },
    });
    expect(of("roles")).toEqual({
      component: "roles",
      points: 8,
      maxPoints: 15,
      applicable: false,
      params: { matchedRoles: [] },
    });
  });

  it("the Reasons come in table order and carry exactly the points that are summed", () => {
    const { reasons, points } = reasonsOf(
      three({ segments: ["s1"], genres: ["pop"] }, { segments: ["s1", "s2"], platforms: ["youtube"] }, {}),
      { projectType: "song" },
    );
    expect(reasons.map((r) => r.component)).toEqual([
      "audience",
      "connection",
      "skills",
      "roles",
      "genre",
      "experience",
      "platform",
      "home",
    ]);
    expect(reasons.map((r) => r.points)).toEqual(points);
  });
});
