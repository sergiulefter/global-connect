import { describe, expect, it } from "vitest";
import {
  anchorDefaults,
  fillQueryDefaults,
  findUnknownQueryIds,
  parseQuery,
  type Query,
  type QueryIdLists,
  type QueryInput,
} from "./query";

const ALL_DEFAULTS: Query = {
  intent: "rank", profile: "auto", connectionPreference: "auto", condition: null, groupConditions: [], positions: [], simultaneous: false, roleSlots: [], unverified: [],
  anchorType: null,
  anchorId: null,
  additionalTalentIds: [],
  resultType: "groups",
  groupSize: 2,
  periodStart: null,
  periodEnd: null,
  goal: "balanced",
  collaboration: "any",
  differentDivisions: false,
  includeExternal: true,
  talentTypes: [],
  divisionIds: [],
  genreIds: [],
  audienceSegmentIds: [],
  skillIds: [],
  roles: [],
  platforms: [],
  energyLevels: [],
  communicationStyles: [],
  projectType: null,
  budget: null,
  excludeTalentIds: [],
  limit: 10,
};

const issuesOf = (input: unknown): string[] => {
  const parsed = parseQuery(input);
  return parsed.success ? [] : parsed.issues;
};

describe("fillQueryDefaults", () => {
  it("fills every field of an empty Query", () => {
    expect(fillQueryDefaults({})).toEqual(ALL_DEFAULTS);
  });

  it("example 1: a guest for a series next month", () => {
    const input: QueryInput = {
      anchorType: "project",
      anchorId: "prj_a_fost_o_gluma",
      periodStart: "2027-01-01",
      periodEnd: "2027-01-31",
      roles: ["guest"],
    };
    expect(fillQueryDefaults(input)).toEqual({
      ...ALL_DEFAULTS,
      ...input,
      resultType: "people",
      goal: "similar_audience",
    });
  });

  it("example 2: a Talent looking for a new audience", () => {
    const input: QueryInput = { anchorType: "talent", anchorId: "tal_a", goal: "new_audience" };
    expect(fillQueryDefaults(input)).toEqual({ ...ALL_DEFAULTS, ...input, resultType: "people" });
  });

  it("example 3: three people from different Divisions for a video series", () => {
    const input: QueryInput = {
      groupSize: 3,
      differentDivisions: true,
      collaboration: "never_worked",
      projectType: "video_series",
    };
    expect(fillQueryDefaults(input)).toEqual({
      ...ALL_DEFAULTS,
      ...input,
      resultType: "groups",
      goal: "balanced",
    });
  });

  it("keeps a value that was given, also when it equals no default", () => {
    const filled = fillQueryDefaults({ anchorType: "brand", anchorId: "brd_x", goal: "balanced" });
    expect(filled.goal).toBe("balanced");
    expect(filled.resultType).toBe("people");
  });

  it("treats an undefined field as missing", () => {
    expect(fillQueryDefaults({ limit: undefined, goal: undefined })).toEqual(ALL_DEFAULTS);
  });
});

describe("anchorDefaults", () => {
  it.each([
    [null, "groups", "balanced"],
    ["talent", "people", "balanced"],
    ["genre", "people", "balanced"],
    ["project", "people", "similar_audience"],
    ["brand", "people", "similar_audience"],
    ["segment", "people", "similar_audience"],
  ] as const)("anchorType %s gives %s and %s", (anchorType, resultType, goal) => {
    expect(anchorDefaults(anchorType)).toEqual({ resultType, goal });
  });
});

describe("parseQuery", () => {
  it("accepts an empty body and returns the default Query", () => {
    expect(parseQuery({})).toEqual({ success: true, query: ALL_DEFAULTS });
  });

  it("rule 1: anchorType without anchorId, and anchorId without anchorType", () => {
    expect(issuesOf({ anchorType: "talent" })).toEqual([expect.stringContaining("rule 1")]);
    // Without an anchorType the default Result Type is groups, so only rule 1 breaks.
    expect(issuesOf({ anchorId: "tal_a" })).toEqual([expect.stringContaining("rule 1")]);
  });

  it("rule 2: people may have no Anchor", () => {
    expect(issuesOf({ resultType: "people" })).toEqual([]);
  });

  it("rule 3: groups only with no Anchor, a Talent Anchor or a Project Anchor", () => {
    for (const anchorType of ["brand", "genre", "segment"]) {
      expect(issuesOf({ anchorType, anchorId: "x", resultType: "groups" })).toEqual([
        expect.stringContaining("rule 3"),
      ]);
    }
    expect(issuesOf({ anchorType: "talent", anchorId: "tal_a", resultType: "groups" })).toEqual([]);
    expect(issuesOf({ anchorType: "project", anchorId: "prj_a", resultType: "groups" })).toEqual([]);
    expect(issuesOf({ resultType: "groups" })).toEqual([]);
  });

  it("rule 4: the period is whole and in order", () => {
    expect(issuesOf({ periodStart: "2027-01-01" })).toEqual([expect.stringContaining("rule 4")]);
    expect(issuesOf({ periodEnd: "2027-01-31" })).toEqual([expect.stringContaining("rule 4")]);
    expect(issuesOf({ periodStart: "2027-02-01", periodEnd: "2027-01-31" })).toEqual([
      expect.stringContaining("rule 4"),
    ]);
    expect(issuesOf({ periodStart: "2027-01-31", periodEnd: "2027-01-31" })).toEqual([]);
  });

  it("rule 6: a Talent Anchor may not be excluded", () => {
    const query = { anchorType: "talent", anchorId: "tal_a", excludeTalentIds: ["tal_b", "tal_a"] };
    expect(issuesOf(query)).toEqual([expect.stringContaining("rule 6")]);
    // The same id is fine when the Anchor is not a Talent.
    expect(issuesOf({ ...query, anchorType: "project" })).toEqual([]);
  });

  it("rejects values outside the allowed ones, unknown fields and bad dates", () => {
    expect(issuesOf({ groupSize: 4 })).not.toEqual([]);
    expect(issuesOf({ limit: 0 })).not.toEqual([]);
    expect(issuesOf({ limit: 11 })).not.toEqual([]);
    expect(issuesOf({ budget: 10.5 })).not.toEqual([]);
    expect(issuesOf({ roles: ["singer"] })).not.toEqual([]);
    expect(issuesOf({ resultType: null })).not.toEqual([]);
    expect(issuesOf({ periodStart: "2027-02-30", periodEnd: "2027-03-01" })).not.toEqual([]);
    expect(issuesOf({ anchor: "tal_a" })).not.toEqual([]);
    expect(issuesOf("a question")).not.toEqual([]);
    expect(issuesOf(null)).not.toEqual([]);
  });
});

describe("findUnknownQueryIds (rule 7)", () => {
  const lists: QueryIdLists = {
    talents: [{ id: "tal_a" }, { id: "tal_b" }],
    projects: [{ id: "prj_p" }],
    brands: [{ id: "brd_b" }],
    genres: [{ id: "gen_pop" }],
    audienceSegments: [{ id: "seg_s" }],
    skills: [{ id: "skl_k" }],
    divisions: [{ id: "div_d" }],
  };

  it("finds nothing when every id exists", () => {
    const query = fillQueryDefaults({
      anchorType: "project",
      anchorId: "prj_p",
      divisionIds: ["div_d"],
      genreIds: ["gen_pop"],
      audienceSegmentIds: ["seg_s"],
      skillIds: ["skl_k"],
      excludeTalentIds: ["tal_a", "tal_b"],
    });
    expect(findUnknownQueryIds(query, lists)).toEqual([]);
  });

  it("looks for the Anchor in the list of its own kind", () => {
    const anchors = [
      ["talent", "tal_a"],
      ["project", "prj_p"],
      ["brand", "brd_b"],
      ["genre", "gen_pop"],
      ["segment", "seg_s"],
    ] as const;
    for (const [anchorType, anchorId] of anchors) {
      expect(findUnknownQueryIds(fillQueryDefaults({ anchorType, anchorId }), lists)).toEqual([]);
    }
    // A Talent's id is not a Project.
    const wrongKind = fillQueryDefaults({ anchorType: "project", anchorId: "tal_a" });
    expect(findUnknownQueryIds(wrongKind, lists)).toEqual(["anchorId: tal_a"]);
  });

  it("names every unknown id with its field", () => {
    const query = fillQueryDefaults({
      divisionIds: ["div_d", "div_x"],
      genreIds: ["gen_x"],
      audienceSegmentIds: ["seg_x"],
      skillIds: ["skl_x"],
      excludeTalentIds: ["tal_x"],
    });
    expect(findUnknownQueryIds(query, lists)).toEqual([
      "divisionIds: div_x",
      "genreIds: gen_x",
      "audienceSegmentIds: seg_x",
      "skillIds: skl_x",
      "excludeTalentIds: tal_x",
    ]);
  });
});

it("accepts zero as a budget but refuses negative budgets", () => {
  expect(parseQuery({ budget: 0 }).success).toBe(true);
  expect(parseQuery({ budget: -1 }).success).toBe(false);
});

it("validates ranked connection preferences and keeps Facts unscored", () => {
  expect(issuesOf({ connectionPreference: "proven" })).toEqual([]);
  expect(issuesOf({ connectionPreference: "unknown" })).not.toEqual([]);
  expect(issuesOf({ intent: "facts", connectionPreference: "discovery" })).not.toEqual([]);
  expect(issuesOf({ intent: "facts" })).toEqual([]);
});
