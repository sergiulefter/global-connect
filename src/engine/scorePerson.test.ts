import { describe, expect, it } from "vitest";
import type { Component, ReasonOf } from "../shared/opportunity";
import { fillQueryDefaults, type QueryInput } from "../shared/query";
import { pathToTeam } from "./connection";
import { indexData } from "./indexData";
import { scorePerson } from "./scorePerson";
import { buildTarget } from "./target";
import { testData, type TestData } from "./testData";

// Each branch of each component, for Result Type `people` (engine.md, step 4).

/** The Reason of one component for one Candidate. */
function score<C extends Component>(
  component: C,
  data: TestData,
  input: QueryInput,
  candidateId = "tal_c",
): ReasonOf<C> {
  const index = indexData(testData(data));
  const query = fillQueryDefaults({ profile: "baseline", ...input });
  const target = buildTarget(query, index);
  const path = pathToTeam(candidateId, target.team, index);
  const reasons = scorePerson(candidateId, path, target, query, index);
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
  return reasons.find((r) => r.component === component) as ReasonOf<C>;
}

const NOT_APPLICABLE = { applicable: false };
const projectAnchor: QueryInput = { anchorType: "project", anchorId: "prj_p" };
const talentAnchor: QueryInput = { anchorType: "talent", anchorId: "tal_anchor" };

describe("audience (25)", () => {
  const data: TestData = {
    talents: [
      { id: "tal_c", segments: ["s1", "s2", "s3"] },
      { id: "tal_no_segments" },
      { id: "tal_anchor", segments: ["s1", "s4"] },
      { id: "tal_anchor_no_segments" },
    ],
    projects: [{ id: "prj_p", segments: ["s1", "s2"] }, { id: "prj_no_segments" }],
  };

  it("similar_audience: J", () => {
    expect(score("audience", data, projectAnchor)).toEqual({
      component: "audience",
      points: 17, // J = 2/3
      maxPoints: 25,
      applicable: true,
      params: { goal: "similar_audience", sharedCount: 2, totalCount: 3 },
    });
  });

  it("new_audience: 1 - J", () => {
    const reason = score("audience", data, { ...projectAnchor, goal: "new_audience" });
    expect(reason.points).toBe(8); // 1/3 of 25 = 8.33
    expect(reason.params).toEqual({ goal: "new_audience", sharedCount: 2, totalCount: 3 });
  });

  it("balanced: 1 - |2J - 1|", () => {
    expect(score("audience", data, { ...projectAnchor, goal: "balanced" }).points).toBe(17); // 2/3
    // Against a Talent Anchor: J = 1/4, so 1/2 of 25, rounded half up.
    const reason = score("audience", data, talentAnchor);
    expect(reason.params).toEqual({ goal: "balanced", sharedCount: 1, totalCount: 4 });
    expect(reason.points).toBe(13);
  });

  it("the Target's segments not set: not applicable", () => {
    const reason = score("audience", data, { anchorType: "genre", anchorId: "gen_pop" });
    expect(reason).toMatchObject({ ...NOT_APPLICABLE, points: 13 });
    expect(reason.params).toEqual({ goal: "balanced", sharedCount: 0, totalCount: 0 });
  });

  it("an Anchor with no Audience Segment is not set: not applicable, whatever the goal", () => {
    for (const goal of ["new_audience", "similar_audience", "balanced"] as const) {
      const project = score("audience", data, { anchorType: "project", anchorId: "prj_no_segments", goal });
      expect(project).toMatchObject({ ...NOT_APPLICABLE, points: 13 });
      const talent = score("audience", data, { anchorType: "talent", anchorId: "tal_anchor_no_segments", goal });
      expect(talent).toMatchObject({ ...NOT_APPLICABLE, points: 13 });
    }
  });

  it("the Talent has no Audience Segment: value 0.5, still applicable", () => {
    for (const goal of ["new_audience", "similar_audience", "balanced"] as const) {
      const reason = score("audience", data, { ...projectAnchor, goal }, "tal_no_segments");
      expect(reason).toMatchObject({ applicable: true, points: 13 });
      expect(reason.params).toEqual({ goal, sharedCount: 0, totalCount: 2 });
    }
  });
});

describe("connection (20)", () => {
  const data: TestData = {
    talents: ["tal_c", "tal_direct", "tal_far", "tal_host", "tal_host_2", "tal_mid"].map((id) => ({ id })),
    projects: [
      { id: "prj_p", talents: [["tal_host", "host"], ["tal_host_2", "co_host"]] },
      { id: "prj_1", talents: ["tal_c", "tal_mid"] },
      { id: "prj_2", talents: ["tal_mid", "tal_host_2"] },
      { id: "prj_3", talents: ["tal_direct", "tal_host_2"] },
      { id: "prj_4", talents: ["tal_direct", "tal_mid"] },
    ],
  };

  it("distance 1: value 0.6", () => {
    const reason = score("connection", data, projectAnchor, "tal_direct");
    expect(reason).toMatchObject({ applicable: true, points: 12, maxPoints: 20 });
    expect(reason.params).toEqual({ directPairs: 1, viaPairs: 0, unconnectedPairs: 0 });
  });

  it("distance 2: value 1.0, from the nearest Talent of the Team", () => {
    const reason = score("connection", data, projectAnchor, "tal_c");
    expect(reason.points).toBe(20);
    expect(reason.params).toEqual({ directPairs: 0, viaPairs: 1, unconnectedPairs: 0 });
  });

  it("otherwise: value 0.2", () => {
    const reason = score("connection", data, projectAnchor, "tal_far");
    expect(reason).toMatchObject({ applicable: true, points: 4 });
    expect(reason.params).toEqual({ directPairs: 0, viaPairs: 0, unconnectedPairs: 1 });
  });

  it("an empty Team: not applicable", () => {
    for (const anchor of [
      { anchorType: "genre", anchorId: "gen_pop" },
      { anchorType: "segment", anchorId: "s1" },
    ] as const) {
      const reason = score("connection", data, anchor);
      expect(reason).toMatchObject({ ...NOT_APPLICABLE, points: 10 });
      expect(reason.params).toEqual({ directPairs: 0, viaPairs: 0, unconnectedPairs: 0 });
    }
  });

  it("a Talent Anchor is the Team", () => {
    const reason = score("connection", data, { anchorType: "talent", anchorId: "tal_host_2" }, "tal_c");
    expect(reason.points).toBe(20);
  });
});

describe("skills (15)", () => {
  const data: TestData = {
    talents: [
      { id: "tal_c", skills: ["k1", "k9"] },
      { id: "tal_all", skills: ["k1", "k2", "k3"] },
      { id: "tal_none" },
      { id: "tal_anchor", skills: ["k1"] },
    ],
    projects: [{ id: "prj_p", skills: ["k3", "k1", "k2"] }, { id: "prj_no_skills" }],
  };

  it("the share of the Target's Skills that the Candidate has", () => {
    const reason = score("skills", data, projectAnchor);
    expect(reason).toMatchObject({ applicable: true, points: 5, maxPoints: 15 }); // 1/3
    expect(reason.params).toEqual({ matchedSkillIds: ["k1"], missingSkillIds: ["k2", "k3"] });
  });

  it("every Skill: 15; no Skill: 0", () => {
    expect(score("skills", data, projectAnchor, "tal_all")).toMatchObject({
      points: 15,
      params: { matchedSkillIds: ["k1", "k2", "k3"], missingSkillIds: [] },
    });
    expect(score("skills", data, projectAnchor, "tal_none")).toMatchObject({
      applicable: true,
      points: 0,
      params: { matchedSkillIds: [], missingSkillIds: ["k1", "k2", "k3"] },
    });
  });

  it("the Target's skills not set: not applicable", () => {
    for (const anchor of [talentAnchor, { anchorType: "project", anchorId: "prj_no_skills" } as const]) {
      const reason = score("skills", data, anchor);
      expect(reason).toMatchObject({ ...NOT_APPLICABLE, points: 8 });
      expect(reason.params).toEqual({ matchedSkillIds: [], missingSkillIds: [] });
    }
  });
});

describe("roles (15)", () => {
  const data: TestData = {
    talents: [
      { id: "tal_c", roles: ["host", "guest", "mentor"] },
      { id: "tal_other", roles: ["director"] },
      { id: "tal_anchor", roles: ["guest"] },
    ],
    projects: [{ id: "prj_p", openRoles: [["guest", 2], ["host", 1], ["comedian", 1]] }, { id: "prj_no_roles" }],
  };

  it("can play at least one of the Target's Roles: 1", () => {
    const reason = score("roles", data, projectAnchor);
    expect(reason).toMatchObject({ applicable: true, points: 15, maxPoints: 15 });
    expect(reason.params).toEqual({ matchedRoles: ["guest", "host"] });
  });

  it("can play none: 0", () => {
    const reason = score("roles", data, projectAnchor, "tal_other");
    expect(reason).toMatchObject({ applicable: true, points: 0 });
    expect(reason.params).toEqual({ matchedRoles: [] });
  });

  it("the Target's roles not set: not applicable", () => {
    for (const anchor of [talentAnchor, { anchorType: "project", anchorId: "prj_no_roles" } as const]) {
      expect(score("roles", data, anchor)).toMatchObject({
        ...NOT_APPLICABLE,
        points: 8,
        params: { matchedRoles: [] },
      });
    }
  });
});

describe("genre (10)", () => {
  const data: TestData = {
    talents: [
      { id: "tal_c", genres: ["pop", "dance"] },
      { id: "tal_same", genres: ["pop", "trap"] },
      { id: "tal_apart", genres: ["folk"] },
      { id: "tal_no_genre" },
      { id: "tal_anchor", genres: ["pop", "trap"] },
      { id: "tal_anchor_no_genre" },
    ],
    projects: [{ id: "prj_p", genres: ["pop", "comedy", "trap"] }, { id: "prj_no_genre" }],
  };

  it("other side is not a Talent: the share of the Target's Genres that the Candidate has", () => {
    const reason = score("genre", data, projectAnchor);
    expect(reason).toMatchObject({ applicable: true, points: 3, maxPoints: 10 }); // 1/3
    expect(reason.params).toEqual({ sharedCount: 1 });
    expect(score("genre", data, projectAnchor, "tal_same").points).toBe(7); // 2/3
    expect(score("genre", data, projectAnchor, "tal_apart").points).toBe(0);
  });

  it("a Genre Anchor: every Candidate has that Genre, so 1", () => {
    const reason = score("genre", data, { anchorType: "genre", anchorId: "pop" });
    expect(reason).toMatchObject({ applicable: true, points: 10, params: { sharedCount: 1 } });
  });

  it("other side is a Talent: J = 0 gives 0.3", () => {
    expect(score("genre", data, talentAnchor, "tal_apart")).toMatchObject({
      applicable: true,
      points: 3,
      params: { sharedCount: 0 },
    });
  });

  it("other side is a Talent: 0 < J < 1 gives 1.0", () => {
    expect(score("genre", data, talentAnchor)).toMatchObject({ points: 10, params: { sharedCount: 1 } });
  });

  it("other side is a Talent: J = 1 gives 0.6", () => {
    expect(score("genre", data, talentAnchor, "tal_same")).toMatchObject({
      points: 6,
      params: { sharedCount: 2 },
    });
  });

  it("the Talent has no Genre: value 0.5, still applicable", () => {
    for (const anchor of [projectAnchor, talentAnchor]) {
      expect(score("genre", data, anchor, "tal_no_genre")).toMatchObject({
        applicable: true,
        points: 5,
        params: { sharedCount: 0 },
      });
    }
  });

  it("the other side's Genres not set: not applicable", () => {
    for (const anchor of [
      { anchorType: "segment", anchorId: "s1" },
      { anchorType: "project", anchorId: "prj_no_genre" },
      { anchorType: "talent", anchorId: "tal_anchor_no_genre" },
    ] as const) {
      expect(score("genre", data, anchor)).toMatchObject({
        ...NOT_APPLICABLE,
        points: 5,
        params: { sharedCount: 0 },
      });
    }
  });
});

describe("experience (5)", () => {
  const data: TestData = {
    brands: [{ id: "brd_b" }],
    talents: ["tal_c", "tal_new", "tal_anchor"].map((id) => ({ id })),
    projects: [
      { id: "prj_p", type: "film" },
      { id: "prj_film", type: "film", talents: ["tal_c"] },
      { id: "prj_campaign", type: "brand_campaign", brandId: "brd_b", talents: ["tal_c"] },
    ],
  };

  it("at least one Project of the Target's type: 1", () => {
    const reason = score("experience", data, projectAnchor);
    expect(reason).toMatchObject({ applicable: true, points: 5, maxPoints: 5 });
    expect(reason.params).toEqual({ projectType: "film", withExperience: 1, total: 1, examples: [{ talentId: "tal_c", projectId: "prj_film" }] });
  });

  it("none: 0", () => {
    const reason = score("experience", data, projectAnchor, "tal_new");
    expect(reason).toMatchObject({ applicable: true, points: 0 });
    expect(reason.params).toEqual({ projectType: "film", withExperience: 0, total: 1 });
  });

  it("a Brand Anchor asks for brand_campaign experience", () => {
    const reason = score("experience", data, { anchorType: "brand", anchorId: "brd_b" });
    expect(reason.params).toEqual({ projectType: "brand_campaign", withExperience: 1, total: 1, examples: [{ talentId: "tal_c", projectId: "prj_campaign" }] });
    expect(reason.points).toBe(5);
  });

  it("the Query's projectType replaces the Anchor's", () => {
    const reason = score("experience", data, { ...projectAnchor, projectType: "song" });
    expect(reason.params).toEqual({ projectType: "song", withExperience: 0, total: 1 });
    expect(score("experience", data, { ...talentAnchor, projectType: "film" }).points).toBe(5);
  });

  it("the Target's projectType not set: not applicable", () => {
    const reason = score("experience", data, talentAnchor);
    expect(reason).toMatchObject({ ...NOT_APPLICABLE, points: 3 });
    expect(reason.params).toEqual({ projectType: null, withExperience: 0, total: 1 });
  });
});

describe("platform (5)", () => {
  const data: TestData = {
    talents: [
      { id: "tal_c", platforms: ["tiktok", "youtube"] },
      { id: "tal_tv", platforms: ["tv"] },
      { id: "tal_no_platform" },
      { id: "tal_anchor", platforms: ["youtube", "tiktok", "live"] },
    ],
    projects: [{ id: "prj_p", platforms: ["youtube"] }, { id: "prj_no_platform" }],
  };

  it("they share at least one Platform: 1", () => {
    const reason = score("platform", data, projectAnchor);
    expect(reason).toMatchObject({ applicable: true, points: 5, maxPoints: 5 });
    expect(reason.params).toEqual({ sharedPlatforms: ["youtube"] });
    expect(score("platform", data, talentAnchor).params).toEqual({ sharedPlatforms: ["tiktok", "youtube"] });
  });

  it("they share none: 0.3", () => {
    const reason = score("platform", data, projectAnchor, "tal_tv");
    expect(reason).toMatchObject({ applicable: true, points: 2 }); // 1.5 rounds up
    expect(reason.params).toEqual({ sharedPlatforms: [] });
  });

  it("the Talent has no Platform: not applicable", () => {
    expect(score("platform", data, projectAnchor, "tal_no_platform")).toMatchObject({
      ...NOT_APPLICABLE,
      points: 3,
    });
  });

  it("the other side has no Platform, or its Platforms are not set: not applicable", () => {
    for (const anchor of [
      { anchorType: "project", anchorId: "prj_no_platform" },
      { anchorType: "genre", anchorId: "pop" },
    ] as const) {
      expect(score("platform", data, anchor)).toMatchObject({
        ...NOT_APPLICABLE,
        points: 3,
        params: { sharedPlatforms: [] },
      });
    }
  });
});

describe("home (5)", () => {
  const data: TestData = {
    talents: [{ id: "tal_c" }, { id: "tal_ext", isExternal: true }],
    projects: [{ id: "prj_p" }],
  };

  it("not External: 1", () => {
    expect(score("home", data, projectAnchor)).toEqual({
      component: "home",
      points: 5,
      maxPoints: 5,
      applicable: true,
      params: { internalCount: 1, total: 1 },
    });
  });

  it("External: 0", () => {
    expect(score("home", data, projectAnchor, "tal_ext")).toMatchObject({
      applicable: true,
      points: 0,
      params: { internalCount: 0, total: 1 },
    });
  });
});
