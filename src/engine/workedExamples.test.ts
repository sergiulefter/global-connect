import { describe, expect, it } from "vitest";
import { fillQueryDefaults } from "../shared/query";
import { runEngine } from "./engine";
import { testData } from "./testData";

// The worked examples of docs/01-architecture/engine.md, with exactly the
// numbers of that file.

const TODAY = "2026-12-13";

describe("worked example 1: people for a Project", () => {
  const data = testData({
    talents: [
      {
        id: "T1",
        genres: ["pop", "dance"],
        segments: ["s1", "s2", "s3"],
        platforms: ["youtube", "tiktok"],
        skills: ["k1"],
        roles: ["guest", "featured"],
        fee: 6000,
        isExternal: false,
      },
      { id: "T3" },
    ],
    projects: [
      {
        id: "P0",
        type: "video_series",
        genres: ["pop", "comedy"],
        segments: ["s1", "s2"],
        platforms: ["youtube"],
        skills: ["k1", "k2"],
        openRoles: [["guest", 2]],
        talents: [["T3", "host"]],
        budget: 5000,
      },
      { id: "p1", type: "music_video", startDate: "2026-06-01", talents: [["T1", "lead"], ["T3", "featured"]] },
    ],
  });
  const query = fillQueryDefaults({ anchorType: "project", anchorId: "P0" });
  const result = runEngine(query, data, TODAY);
  const [opportunity] = result.opportunities;

  it("uses the defaults of a Project Anchor: people, similar audience", () => {
    expect(query.resultType).toBe("people");
    expect(query.goal).toBe("similar_audience");
  });

  it("proposes T1 only: T3 is on the Project", () => {
    expect(result.opportunities.map((o) => o.id)).toEqual(["T1"]);
    expect(result.hidden).toEqual({ unavailable: 0, exclusivity: 0, restriction: 0 });
    expect(result.warnings).toEqual([]);
  });

  it("gives each component the points of the table", () => {
    expect(opportunity.reasons.map((r) => [r.component, r.points, r.maxPoints, r.applicable])).toEqual([
      ["audience", 17, 25, true],
      ["connection", 12, 20, true],
      ["skills", 8, 15, true],
      ["roles", 15, 15, true],
      ["genre", 5, 10, true],
      ["experience", 0, 5, true],
      ["platform", 5, 5, true],
      ["home", 5, 5, true],
    ]);
  });

  it("Opportunity Score = 67", () => {
    expect(opportunity.score).toBe(67);
  });

  it("returns the params of every Reason", () => {
    expect(opportunity.reasons.map((r) => r.params)).toEqual([
      { goal: "similar_audience", sharedCount: 2, totalCount: 3 },
      { directPairs: 1, viaPairs: 0, unconnectedPairs: 0 },
      { matchedSkillIds: ["k1"], missingSkillIds: ["k2"] },
      { matchedRoles: ["guest"] },
      { sharedCount: 1 },
      { projectType: "video_series", withExperience: 0, total: 1 },
      { sharedPlatforms: ["youtube"] },
      { internalCount: 1, total: 1 },
    ]);
  });

  it("Fits Roles: guest", () => {
    expect(opportunity.fitsRoles).toEqual(["guest"]);
  });

  it("Connection Path: distance 1, project p1", () => {
    expect(opportunity.connectionPaths).toEqual([
      { fromId: "T1", toId: "T3", distance: 1, viaTalentId: null, projectIds: ["p1"] },
    ]);
  });

  it("Audience expansion: T1 brings s3", () => {
    expect(opportunity.audienceExpansion).toEqual([{ talentId: "T1", segmentIds: ["s3"] }]);
  });

  it("has one member, T1", () => {
    expect(opportunity.members).toEqual([
      {
        id: "T1",
        name: "T1",
        type: "singer",
        divisionId: "div_a",
        divisionName: "div_a",
        isExternal: false,
        reach: null,
        reachTrend: null,
        energyLevel: null,
        energyType: null,
        communicationStyle: null,
        fee: 6000,
      },
    ]);
  });

  it("Risks: over_budget (6000 > 5000), recent_collaboration (T1, T3, p1)", () => {
    expect(opportunity.risks).toEqual([
      { code: "over_budget", params: { talentIds: ["T1"], totalFee: 6000, budget: 5000 } },
      { code: "recent_collaboration", params: { talentIds: ["T1", "T3"], projectId: "p1" } },
    ]);
  });

  it("Unknowns: availability_not_checked", () => {
    expect(opportunity.unknowns).toEqual([{ code: "availability_not_checked", params: {} }]);
  });
});

describe("worked example 2: a group", () => {
  it.todo("U1 + U2: Opportunity Score = 78, with the points of the table");
  it.todo("Connection Path: distance 2, via U3, projects q1 and q2");
  it.todo("Audience expansion: U1 brings s1; U2 brings s3, s4. Risks: none");
});
