import { describe, expect, it } from "vitest";
import { engineResultSchema } from "../shared/opportunity";
import { fillQueryDefaults, type QueryInput } from "../shared/query";
import { runEngine } from "./engine";
import { testData, type TestData } from "./testData";

const TODAY = "2026-12-13";

const run = (data: TestData, input: QueryInput, today = TODAY) =>
  runEngine(fillQueryDefaults(input), testData(data), today);
const idsOf = (data: TestData, input: QueryInput) => run(data, input).opportunities.map((o) => o.id);
const talents = (...ids: string[]) => ids.map((id) => ({ id }));

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const item of Object.values(value)) deepFreeze(item);
  }
  return value;
}

describe("step 3 with people: past collaboration", () => {
  const data: TestData = {
    talents: talents("tal_host_a", "tal_host_b", "tal_worked_a", "tal_worked_b", "tal_via", "tal_new"),
    projects: [
      { id: "prj_show", type: "video_series", talents: [["tal_host_a", "host"], ["tal_host_b", "co_host"]] },
      { id: "prj_1", talents: ["tal_worked_a", "tal_host_a"] },
      { id: "prj_2", talents: ["tal_worked_b", "tal_host_b"] },
      { id: "prj_3", talents: ["tal_via", "tal_worked_a"] },
    ],
  };
  const anchor: QueryInput = { anchorType: "project", anchorId: "prj_show" };

  it("any keeps everyone", () => {
    expect(idsOf(data, anchor).sort()).toEqual(["tal_new", "tal_via", "tal_worked_a", "tal_worked_b"]);
  });

  it("never_worked drops a Candidate who shares a Project with any Talent of the Team", () => {
    const kept = idsOf(data, { ...anchor, collaboration: "never_worked" });
    expect(kept.sort()).toEqual(["tal_new", "tal_via"]);
  });

  it("worked_before drops a Candidate who shares a Project with no Talent of the Team", () => {
    const kept = idsOf(data, { ...anchor, collaboration: "worked_before" });
    expect(kept.sort()).toEqual(["tal_worked_a", "tal_worked_b"]);
  });

  it("with a Talent Anchor the Team is that Talent", () => {
    const talentAnchor: QueryInput = { anchorType: "talent", anchorId: "tal_worked_a" };
    expect(idsOf(data, { ...talentAnchor, collaboration: "worked_before" }).sort()).toEqual([
      "tal_host_a",
      "tal_via",
    ]);
    expect(idsOf(data, { ...talentAnchor, collaboration: "never_worked" }).sort()).toEqual([
      "tal_host_b",
      "tal_new",
      "tal_worked_b",
    ]);
  });

  it("with an empty Team, never_worked and worked_before do nothing", () => {
    const withGenre: TestData = { talents: data.talents?.map((t) => ({ ...t, genres: ["pop"] })), projects: data.projects };
    const genreAnchor: QueryInput = { anchorType: "genre", anchorId: "pop" };
    const all = idsOf(withGenre, genreAnchor);
    expect(all).toHaveLength(6);
    expect(idsOf(withGenre, { ...genreAnchor, collaboration: "never_worked" })).toEqual(all);
    expect(idsOf(withGenre, { ...genreAnchor, collaboration: "worked_before" })).toEqual(all);
  });
});

describe("step 6: order and cut", () => {
  const data: TestData = {
    talents: [
      { id: "tal_d", genres: ["pop"] },
      { id: "tal_b", genres: ["pop"] },
      { id: "tal_top", genres: ["pop", "rock"] },
      { id: "tal_a", genres: ["pop"] },
      { id: "tal_c", genres: ["pop"] },
      { id: "tal_low", genres: ["pop"], isExternal: true },
    ],
    projects: [{ id: "prj_p", genres: ["pop", "rock"] }],
  };
  const anchor: QueryInput = { anchorType: "project", anchorId: "prj_p" };

  it("with the same score, the larger Reach comes first; an unknown Reach counts as 0; then the id", () => {
    const reach: Record<string, number | null> = { tal_a: null, tal_b: 500, tal_c: 9000, tal_d: 500, tal_top: null, tal_low: 1_000_000 };
    const withReach: TestData = { ...data, talents: data.talents?.map((t) => ({ ...t, reach: reach[t.id] })) };
    const result = run(withReach, anchor);
    // The score still comes first: tal_top has no Reach, and tal_low has the largest of all.
    expect(result.opportunities.map((o) => o.id)).toEqual(["tal_top", "tal_c", "tal_b", "tal_d", "tal_a", "tal_low"]);
    expect(result.opportunities.map((o) => o.score)).toEqual(run(data, anchor).opportunities.map((o) => o.score));
  });

  it("sorts by score descending, then by id ascending", () => {
    const result = run(data, anchor);
    expect(result.opportunities.map((o) => o.id)).toEqual([
      "tal_top",
      "tal_a",
      "tal_b",
      "tal_c",
      "tal_d",
      "tal_low",
    ]);
    const scores = result.opportunities.map((o) => o.score);
    expect(scores[0]).toBeGreaterThan(scores[1]);
    expect(new Set(scores.slice(1, 5)).size).toBe(1);
    expect(scores[5]).toBeLessThan(scores[4]);
  });

  it("the id of a people Opportunity is the Candidate's id", () => {
    for (const opportunity of run(data, anchor).opportunities) {
      expect(opportunity.id).toBe(opportunity.members[0].id);
      expect(opportunity.members).toHaveLength(1);
    }
  });

  it("keeps the first `limit`", () => {
    expect(idsOf(data, { ...anchor, limit: 3 })).toEqual(["tal_top", "tal_a", "tal_b"]);
    expect(idsOf(data, { ...anchor, limit: 1 })).toEqual(["tal_top"]);
  });

  it("keeps at most 10 by default", () => {
    const many: TestData = {
      talents: Array.from({ length: 25 }, (_, i) => ({ id: `tal_${String(i).padStart(2, "0")}` })),
      projects: [{ id: "prj_p" }],
    };
    expect(idsOf(many, anchor)).toEqual(
      Array.from({ length: 10 }, (_, i) => `tal_${String(i).padStart(2, "0")}`),
    );
  });
});

describe("explanation data with people", () => {
  const data: TestData = {
    talents: [
      { id: "tal_c", segments: ["s1", "s2"], roles: ["guest"] },
      { id: "tal_anchor", segments: ["s2", "s3"] },
    ],
    projects: [{ id: "prj_bare" }],
  };

  it("Fits Roles is empty when the Target has no roles", () => {
    const [opportunity] = run(data, { anchorType: "talent", anchorId: "tal_anchor" }).opportunities;
    expect(opportunity.fitsRoles).toEqual([]);
  });

  it("audience expansion: what the Candidate has that the Target does not", () => {
    const [opportunity] = run(data, { anchorType: "talent", anchorId: "tal_anchor" }).opportunities;
    expect(opportunity.audienceExpansion).toEqual([{ talentId: "tal_c", segmentIds: ["s1"] }]);
  });

  it("audience expansion is empty when the Target's segments are not set", () => {
    const [first] = run(data, { anchorType: "project", anchorId: "prj_bare" }).opportunities;
    expect(first.audienceExpansion).toEqual([{ talentId: "tal_anchor", segmentIds: [] }]);
  });

  it("there is no Connection Path when the Team is empty, and one when it is not", () => {
    const [noTeam] = run(data, { anchorType: "project", anchorId: "prj_bare" }).opportunities;
    expect(noTeam.connectionPaths).toEqual([]);
    const [withTeam] = run(data, { anchorType: "talent", anchorId: "tal_anchor" }).opportunities;
    expect(withTeam.connectionPaths).toEqual([
      { fromId: "tal_c", toId: "tal_anchor", distance: null, viaTalentId: null, projectIds: [] },
    ]);
  });

  it("the score is the sum of the eight points", () => {
    for (const opportunity of run(data, { anchorType: "talent", anchorId: "tal_anchor" }).opportunities) {
      expect(opportunity.reasons).toHaveLength(8);
      expect(opportunity.score).toBe(opportunity.reasons.reduce((sum, r) => sum + r.points, 0));
    }
  });
});

describe("anchor_unavailable", () => {
  const data: TestData = {
    talents: [{ id: "tal_anchor", unavailable: [["2027-01-10", "2027-01-20"]] }, { id: "tal_b" }],
  };
  const anchor: QueryInput = { anchorType: "talent", anchorId: "tal_anchor" };

  it("returns no Opportunities, the warning, and hidden counts of 0", () => {
    expect(run(data, { ...anchor, periodStart: "2027-01-01", periodEnd: "2027-01-31" })).toEqual({
      opportunities: [],
      hidden: { unavailable: 0, exclusivity: 0, restriction: 0 },
      warnings: ["anchor_unavailable"],
    });
  });

  it("is not raised without a period", () => {
    const result = run(data, anchor, "2027-01-15");
    expect(result.warnings).toEqual([]);
    expect(result.opportunities.map((o) => o.id)).toEqual(["tal_b"]);
  });
});

describe("query-spec rule 5: the list filters apply to every Talent except a Talent Anchor", () => {
  it("a Talent Anchor that fails the filters is still the Anchor", () => {
    const data: TestData = {
      talents: [
        { id: "tal_anchor", type: "producer", isExternal: true },
        { id: "tal_singer", type: "singer" },
        { id: "tal_actor", type: "actor" },
      ],
    };
    const result = run(data, {
      anchorType: "talent",
      anchorId: "tal_anchor",
      talentTypes: ["singer"],
      includeExternal: false,
    });
    expect(result.warnings).toEqual([]);
    expect(result.opportunities.map((o) => o.id)).toEqual(["tal_singer"]);
    expect(result.opportunities[0].connectionPaths[0].toId).toBe("tal_anchor");
  });
});

describe("the Engine is pure", () => {
  const data: TestData = {
    talents: [
      { id: "tal_a", genres: ["pop"], segments: ["s1"], roles: ["guest"], platforms: ["youtube"], fee: 100 },
      { id: "tal_b", genres: ["rock"], segments: ["s2"], skills: ["k1"] },
      { id: "tal_c", segments: ["s1", "s2"], unavailable: [["2027-01-01", "2027-01-02"]] },
      { id: "tal_host" },
    ],
    projects: [
      {
        id: "prj_p",
        type: "video_series",
        genres: ["pop"],
        segments: ["s1"],
        skills: ["k1"],
        openRoles: [["guest", 1]],
        platforms: ["youtube"],
        talents: [["tal_host", "host"]],
      },
      { id: "prj_1", talents: ["tal_a", "tal_host"] },
    ],
  };
  const input: QueryInput = {
    anchorType: "project",
    anchorId: "prj_p",
    periodStart: "2027-01-01",
    periodEnd: "2027-01-31",
  };

  it("gives identical output for the same input, run twice", () => {
    const first = run(data, input);
    const second = run(data, input);
    expect(second).toEqual(first);
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
  });

  it("does not depend on the order of the rows in Active Data", () => {
    const activeData = testData(data);
    const reversed = Object.fromEntries(
      Object.entries(activeData).map(([table, rows]) => [table, [...rows].reverse()]),
    ) as typeof activeData;
    const query = fillQueryDefaults(input);
    expect(runEngine(query, reversed, TODAY)).toEqual(runEngine(query, activeData, TODAY));
  });

  it("changes neither the Query nor Active Data", () => {
    const activeData = deepFreeze(testData(data));
    const query = deepFreeze(fillQueryDefaults(input));
    expect(() => runEngine(query, activeData, TODAY)).not.toThrow();
  });

  it("returns an answer of the shared shape", () => {
    const result = run(data, input);
    expect(result.opportunities.length).toBeGreaterThan(0);
    expect(() => engineResultSchema.parse(result)).not.toThrow();
  });
});

describe("60 Talents and groupSize 3 without an Anchor", () => {
  // Made by rule, not by chance, so every run scores the same 34,220 groups.
  const PLATFORMS = ["youtube", "tiktok", "instagram"] as const;
  const number = (i: number) => String(i).padStart(2, "0");
  const data = testData({
    talents: Array.from({ length: 60 }, (_, i) => ({
      id: `tal_${number(i)}`,
      divisionId: `div_${i % 5}`,
      isExternal: i % 7 === 0,
      reach: 1000 * (1 + (i % 9)),
      fee: i % 6 === 0 ? null : 500 + 100 * (i % 4),
      segments: i % 11 === 0 ? [] : [`seg_${i % 12}`, `seg_${(i * 5) % 12}`, `seg_${(i * 7) % 12}`],
      genres: [`gen_${i % 8}`, `gen_${(i * 3) % 8}`],
      platforms: i % 13 === 0 ? [] : [PLATFORMS[i % 3], PLATFORMS[(i * 2) % 3]],
    })),
    projects: Array.from({ length: 45 }, (_, i) => ({
      id: `prj_${number(i)}`,
      type: i % 2 === 0 ? ("video_series" as const) : ("song" as const),
      startDate: `202${4 + (i % 3)}-0${1 + (i % 9)}-15`,
      talents: [`tal_${number(i % 60)}`, `tal_${number((i * 7 + 3) % 60)}`, `tal_${number((i * 13 + 11) % 60)}`],
    })),
  });
  const query = fillQueryDefaults({ groupSize: 3, projectType: "video_series", budget: 2000 });

  it("returns in under 300 ms", () => {
    runEngine(query, data, TODAY); // The first run also pays for loading the code.
    const started = performance.now();
    const result = runEngine(query, data, TODAY);
    const elapsed = performance.now() - started;
    expect(result.opportunities).toHaveLength(query.limit);
    expect(elapsed).toBeLessThan(300);
  });

  it("gives the best groups first, each of the shared shape, the same on every run", () => {
    const result = runEngine(query, data, TODAY);
    const scores = result.opportunities.map((o) => o.score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(result.opportunities.every((o) => o.members.length === 3)).toBe(true);
    expect(() => engineResultSchema.parse(result)).not.toThrow();
    expect(JSON.stringify(runEngine(query, data, TODAY))).toBe(JSON.stringify(result));
  });

  it("changes neither the Query nor Active Data", () => {
    expect(() => runEngine(deepFreeze(fillQueryDefaults({ groupSize: 3 })), deepFreeze(data), TODAY)).not.toThrow();
  });
});

describe("factual list ordering", () => {
  it("orders by credit count desc, latest credit date desc (no credit last), then name asc, then id asc", () => {
    const names: Record<string, string> = {
      tal_b: "Beta",
      tal_a: "Alpha",
      tal_two_old: "Zed",
      tal_three: "Charlie",
      tal_two_new: "Alex",
      tal_same_2: "Same",
      tal_same_1: "Same",
    };
    const base = testData({
      talents: Object.keys(names).map((id) => ({ id })),
      projects: [
        { id: "prj_show", type: "video_series" },
        { id: "prj_ep1", type: "episode", parentId: "prj_show", startDate: "2024-01-01", talents: [["tal_three", "guest"], ["tal_two_old", "guest"]] },
        { id: "prj_ep2", type: "episode", parentId: "prj_show", startDate: "2024-06-01", talents: [["tal_three", "guest"], ["tal_two_old", "guest"]] },
        { id: "prj_ep3", type: "episode", parentId: "prj_show", startDate: "2025-02-01", talents: [["tal_three", "guest"], ["tal_two_new", "guest"]] },
        { id: "prj_ep4", type: "episode", parentId: "prj_show", startDate: "2026-01-01", talents: [["tal_two_new", "guest"]] },
      ],
    });
    const active = { ...base, talents: base.talents.map((t) => ({ ...t, name: names[t.id] ?? t.name })) };
    const withCredits = runEngine(fillQueryDefaults({ intent: "facts", condition: { history: { projectId: "prj_show", roles: ["guest"], min: 2 } } }), active, TODAY);
    expect(withCredits.facts?.map((f) => f.talentId)).toEqual(["tal_three", "tal_two_new", "tal_two_old"]);

    const noCredits = runEngine(fillQueryDefaults({ intent: "facts" }), active, TODAY);
    expect(noCredits.facts?.map((f) => f.talentId)).toEqual([
      "tal_two_new", "tal_a", "tal_b", "tal_three", "tal_same_1", "tal_same_2", "tal_two_old",
    ]);
  });
});
