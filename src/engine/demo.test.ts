import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readSeedFiles } from "../server/db/seedFiles";
import type { ActiveData } from "../shared/activeData";
import { fillQueryDefaults, findUnknownQueryIds, type QueryInput } from "../shared/query";
import { runEngine } from "./engine";

// The Engine on the real Dataset, against what docs/00-product/demo-script.md
// says the screen must show. The cast (S, H, B, C, E, P, X) is the one of
// that file. If the Dataset changes, this is the test that says the demo
// still holds.

const TODAY = "2026-12-13";
const data = readSeedFiles(join(process.cwd(), "data", "seed"));

const S = "prj_a_fost_o_gluma";
const H = "tal_micutzu";
const B = "tal_george_tanase";
const C = "tal_costi_max";
const E = "tal_codin_maticiuc";
const P = "tal_selly";

const STEP_1: QueryInput = {
  anchorType: "project",
  anchorId: S,
  periodStart: "2027-01-01",
  periodEnd: "2027-01-31",
  roles: ["guest"],
};

function run(input: QueryInput, activeData: ActiveData = data) {
  const query = fillQueryDefaults(input);
  expect(findUnknownQueryIds(query, activeData)).toEqual([]);
  return runEngine(query, activeData, TODAY);
}

describe("demo step 1: a guest for A fost o Glumă in January 2027", () => {
  const result = run(STEP_1);
  const ranked = result.opportunities.map((o) => o.id);

  it("ranks B first and C second, B one point above C", () => {
    expect(ranked.slice(0, 2)).toEqual([B, C]);
    expect(result.opportunities[0].score - result.opportunities[1].score).toBe(1);
  });

  it("gives the top of the list these scores", () => {
    expect(result.opportunities.slice(0, 6).map((o) => [o.score, o.id])).toEqual([
      [71, B],
      [70, C],
      [68, "tal_dracea"],
      [68, "tal_ionut_rusu"],
      [67, E],
      [66, "tal_bromania"],
    ]);
  });

  it("has E in the top 5, with the External mark", () => {
    expect(ranked.slice(0, 5)).toContain(E);
    expect(result.opportunities.find((o) => o.id === E)?.members[0].isExternal).toBe(true);
  });

  it("returns 10 cards of one person each, every one with Fits: guest", () => {
    expect(result.opportunities).toHaveLength(10);
    for (const opportunity of result.opportunities) {
      expect(opportunity.members).toHaveLength(1);
      expect(opportunity.fitsRoles).toEqual(["guest"]);
    }
  });

  it("one Talent in the top 5 other than B has no Fee, shown as an Unknown on that card", () => {
    const withoutFee = result.opportunities
      .slice(0, 5)
      .filter((o) => o.unknowns.some((u) => u.code === "fee_missing"));
    expect(withoutFee.map((o) => o.id)).toEqual(["tal_dracea"]);
    expect(withoutFee[0].unknowns).toEqual([{ code: "fee_missing", params: { talentId: "tal_dracea" } }]);
  });

  it("proposes neither host of S", () => {
    expect(ranked).not.toContain(H);
    expect(ranked).not.toContain("tal_catalin_bordea");
  });

  it("hides nobody at the start", () => {
    expect(result.hidden).toEqual({ unavailable: 0, exclusivity: 0, restriction: 0 });
    expect(result.warnings).toEqual([]);
  });
});

describe("demo step 2: the B card", () => {
  const b = run(STEP_1).opportunities[0];

  it("has eight Reasons whose points add up to the score", () => {
    expect(b.reasons).toHaveLength(8);
    expect(b.reasons.reduce((sum, r) => sum + r.points, 0)).toBe(b.score);
  });

  it("shows the Connection Path B → P → H, through two episodes of Testul Poligraf", () => {
    expect(b.connectionPaths).toHaveLength(1);
    const [path] = b.connectionPaths;
    expect(path).toMatchObject({ fromId: B, toId: H, distance: 2, viaTalentId: P });
    const titles = path.projectIds.map((id) => data.projects.find((p) => p.id === id)?.title);
    expect(titles).toHaveLength(2);
    expect(titles[0]).toMatch(/^IONUT RUSU vs\. GEORGE TANASE/);
    expect(titles[1]).toMatch(/^MICUTZU vs\. ADRIAN NICOLAE/);
    for (const id of path.projectIds) {
      expect(data.projects.find((p) => p.id === id)?.parentId).toBe("prj_testul_poligraf");
    }
  });

  it("carries the Risk over budget: B's Fee is larger than S's Budget", () => {
    const fee = data.talents.find((t) => t.id === B)?.fee;
    const budget = data.projects.find((p) => p.id === S)?.budget;
    expect(b.risks[0]).toEqual({
      code: "over_budget",
      params: { talentIds: [B], totalFee: fee, budget },
    });
  });

  it("has no Unknown: the period is set, B has a Fee and Audience Segments", () => {
    expect(b.unknowns).toEqual([]);
  });

  it("brings at least one Audience Segment that S does not have", () => {
    expect(b.audienceExpansion).toHaveLength(1);
    expect(b.audienceExpansion[0].talentId).toBe(B);
    expect(b.audienceExpansion[0].segmentIds.length).toBeGreaterThan(0);
  });
});

describe("demo step 3: include external turned off", () => {
  it("E disappears and nothing else changes order", () => {
    const before = run(STEP_1).opportunities.map((o) => o.id);
    const after = run({ ...STEP_1, includeExternal: false }).opportunities.map((o) => o.id);
    expect(after).not.toContain(E);
    const withoutExternal = before.filter(
      (id) => !data.talents.find((t) => t.id === id)?.isExternal,
    );
    expect(after.slice(0, withoutExternal.length)).toEqual(withoutExternal);
  });
});

describe("demo step 4: B becomes unavailable for two months", () => {
  const changed: ActiveData = {
    ...data,
    unavailability: [
      ...data.unavailability,
      {
        id: "una_demo",
        talentId: B,
        startDate: "2026-12-13",
        endDate: "2027-02-13",
        reason: null,
        source: "Demo",
        updatedAt: "2026-12-13T10:00:00Z",
      },
    ],
  };

  it("B is gone, C is first, and exactly 1 person is not shown: unavailable", () => {
    const result = run({ ...STEP_1, includeExternal: false }, changed);
    expect(result.opportunities.map((o) => o.id)).not.toContain(B);
    expect(result.opportunities[0].id).toBe(C);
    expect(result.hidden).toEqual({ unavailable: 1, exclusivity: 0, restriction: 0 });
  });
});

describe("if a juror asks", () => {
  it("a Brand Anchor: Brizzo Fizz hides 1 person, Killa Fonic, under Exclusivity", () => {
    const result = run({ anchorType: "brand", anchorId: "brd_brizzo_fizz" });
    expect(result.opportunities).toHaveLength(10);
    expect(result.hidden).toEqual({ unavailable: 0, exclusivity: 1, restriction: 0 });
    expect(result.opportunities.map((o) => o.id)).not.toContain("tal_killa_fonic");
  });

  it("a Brand Anchor: after the competitor's Exclusivity ends, nobody is hidden", () => {
    const later = { periodStart: "2027-09-01", periodEnd: "2027-09-30" };
    const result = run({ anchorType: "brand", anchorId: "brd_brizzo_fizz", ...later });
    expect(result.hidden).toEqual({ unavailable: 0, exclusivity: 0, restriction: 0 });
  });

  it("a Talent Anchor: B's page, \"Find people for this\"", () => {
    const result = run({ anchorType: "talent", anchorId: B });
    expect(result.opportunities).toHaveLength(10);
    expect(result.opportunities.map((o) => o.id)).not.toContain(B);
    for (const opportunity of result.opportunities) {
      expect(opportunity.connectionPaths).toHaveLength(1);
      expect(opportunity.connectionPaths[0].toId).toBe(B);
    }
  });
});

describe("every Anchor kind returns a ranked list (F3)", () => {
  it.each<[string, QueryInput]>([
    ["talent", { anchorType: "talent", anchorId: "tal_antonia" }],
    ["project", { anchorType: "project", anchorId: "prj_testul_poligraf" }],
    ["brand", { anchorType: "brand", anchorId: "brd_tavira_mobil" }],
    ["genre", { anchorType: "genre", anchorId: "gen_trap" }],
    ["segment", { anchorType: "segment", anchorId: "seg_genz_urban_festivals" }],
  ])("%s", (_kind, input) => {
    const { opportunities } = run(input);
    expect(opportunities.length).toBeGreaterThan(0);
    const order = opportunities.map((o) => [o.score, o.id] as const);
    const sortedOrder = [...order].sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : 1));
    expect(order).toEqual(sortedOrder);
    for (const opportunity of opportunities) {
      expect(opportunity.score).toBe(opportunity.reasons.reduce((sum, r) => sum + r.points, 0));
      expect(opportunity.score).toBeGreaterThanOrEqual(0);
      expect(opportunity.score).toBeLessThanOrEqual(100);
    }
  });
});

describe("demo step 5: three people from different Divisions who never worked together, for a video series", () => {
  const STEP_5: QueryInput = {
    resultType: "groups",
    groupSize: 3,
    differentDivisions: true,
    collaboration: "never_worked",
    projectType: "video_series",
  };
  const result = run(STEP_5);

  it("returns at least 5 groups", () => {
    expect(result.opportunities.length).toBeGreaterThanOrEqual(5);
    expect(result.warnings).toEqual([]);
  });

  it("the first group has three Talents from three Divisions", () => {
    const [first] = result.opportunities;
    expect(first.members).toHaveLength(3);
    expect(new Set(first.members.map((m) => m.divisionId)).size).toBe(3);
  });

  it("in every group no two members share a Division or a Project", () => {
    for (const opportunity of result.opportunities) {
      expect(new Set(opportunity.members.map((m) => m.divisionId)).size).toBe(3);
      expect(opportunity.connectionPaths).toHaveLength(3);
      expect(opportunity.connectionPaths.every((path) => path.distance !== 1)).toBe(true);
      expect(opportunity.id).toBe(opportunity.members.map((m) => m.id).join("+"));
      expect(opportunity.score).toBe(opportunity.reasons.reduce((sum, r) => sum + r.points, 0));
    }
  });

  it("groups with a Talent Anchor all include the Anchor", () => {
    const anchored = run({ anchorType: "talent", anchorId: "tal_antonia", resultType: "groups", groupSize: 3 });
    expect(anchored.opportunities.length).toBeGreaterThan(0);
    for (const opportunity of anchored.opportunities) {
      expect(opportunity.members.map((m) => m.id)).toContain("tal_antonia");
    }
  });
});
