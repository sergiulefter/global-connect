import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readSeedFiles } from "../server/db/seedFiles";
import type { ActiveData } from "../shared/activeData";
import { fillQueryDefaults, findUnknownQueryIds, type QueryInput } from "../shared/query";
import { runEngine } from "./engine";
import { testData } from "./testData";

// The Engine on the real Dataset, against what docs/00-product/demo-script.md
// says the screen must show. The cast (S, H, B, C, E, P, X) is the one of
// that file. If the Dataset changes, this is the test that says the demo
// still holds.

const TODAY = "2026-12-13";
const data = readSeedFiles(join(process.cwd(), "data", "seed"));

const S = "prj_a_fost_o_gluma";
const H = "tal_micutzu";
const B = "tal_dracea";
const C = "tal_bromania";
const E = "tal_codin_maticiuc";

const STEP_1: QueryInput = {
  profile: "baseline",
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

  it("ranks Mădălin Cîrje and B at 68, with E and C in the top five", () => {
    expect(ranked.slice(0, 5)).toEqual(["tal_madalin_cirje", B, E, "tal_adrian_nicolae", C]);
    expect(result.opportunities.slice(0, 5).map((o) => o.score)).toEqual([68, 68, 67, 67, 66]);
  });

  it("gives the top of the list these scores", () => {
    expect(result.opportunities.slice(0, 6).map((o) => [o.score, o.id])).toEqual([
      // The same score: the larger Reach first (engine.md, step 6).
      [68, "tal_madalin_cirje"],
      [68, B],
      [67, E],
      [67, "tal_adrian_nicolae"],
      [66, C],
      [63, "tal_george_tanase"],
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

  it("shows each missing Fee as an Unknown when a budget is set", () => {
    expect(result.opportunities.slice(0, 5).flatMap((o) => o.unknowns.filter((u) => u.code === "fee_missing"))).toEqual([]);
    const priced = testData({
      talents: [
        { id: "tal_host", roles: ["host"] },
        { id: "tal_no_fee_1", roles: ["guest"], fee: null },
        { id: "tal_no_fee_2", roles: ["guest"], fee: null },
        { id: "tal_with_fee", roles: ["guest"], fee: 1000 },
      ],
      projects: [{ id: "prj_show", type: "video_series", status: "active", budget: 1500, openRoles: [["guest", 2]], talents: [["tal_host", "host"]] }],
    });
    const withBudget = run({ anchorType: "project", anchorId: "prj_show", roles: ["guest"] }, priced);
    const withoutFee = withBudget.opportunities.flatMap((opportunity) =>
      opportunity.unknowns.filter((unknown) => unknown.code === "fee_missing")
        .map((unknown) => ({ opportunityId: opportunity.id, talentId: unknown.params.talentId })),
    );
    expect(withoutFee).toEqual([
      { opportunityId: "tal_no_fee_1", talentId: "tal_no_fee_1" },
      { opportunityId: "tal_no_fee_2", talentId: "tal_no_fee_2" },
    ]);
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

describe("demo step 2: the B, E and C cards", () => {
  const opportunities = run(STEP_1).opportunities;
  const b = opportunities.find((o) => o.id === B)!;
  const e = opportunities.find((o) => o.id === E)!;

  it("has eight Reasons whose points add up to the score", () => {
    expect(b.reasons).toHaveLength(8);
    expect(b.reasons.reduce((sum, r) => sum + r.points, 0)).toBe(b.score);
  });

  it("shows B's direct Connection Path to Bordea through Mentorii", () => {
    expect(b.connectionPaths).toEqual([{
      fromId: B,
      toId: "tal_catalin_bordea",
      distance: 1,
      viaTalentId: null,
      projectIds: ["prj_mentorii"],
    }]);
  });

  it("shows the indirect Connection Path E → C → H through Miami Bici 2 and Teambuilding 2", () => {
    expect(e.connectionPaths).toEqual([{
      fromId: E,
      toId: H,
      distance: 2,
      viaTalentId: C,
      projectIds: ["prj_miami_bici_2", "prj_teambuilding_2"],
    }]);
  });

  it("shows over budget when Fee exceeds Budget, and fee missing only when Fee is empty", () => {
    const priced = testData({
      talents: [
        { id: "tal_host", roles: ["host"] },
        { id: "tal_b", roles: ["guest"], fee: null },
        { id: "tal_e", roles: ["guest"], fee: 800 },
        { id: "tal_c", roles: ["guest"], fee: 2500 },
      ],
      projects: [{ id: "prj_s", type: "video_series", status: "active", budget: 1500, openRoles: [["guest", 2]], talents: [["tal_host", "host"]] }],
    });
    const cards = run({ anchorType: "project", anchorId: "prj_s", roles: ["guest"], periodStart: "2027-01-01", periodEnd: "2027-01-31" }, priced).opportunities;
    const cardB = cards.find((o) => o.id === "tal_b")!;
    const cardE = cards.find((o) => o.id === "tal_e")!;
    const cardC = cards.find((o) => o.id === "tal_c")!;
    expect(cardC.risks[0]).toEqual({
      code: "over_budget",
      params: { talentIds: ["tal_c"], totalFee: 2500, budget: 1500 },
    });
    expect(cardB.unknowns).toEqual([{ code: "fee_missing", params: { talentId: "tal_b" } }]);
    expect(cardE.unknowns).toEqual([]);
    expect(cardC.unknowns).toEqual([]);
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
    expect(after.slice(0, 2)).toEqual([B, C]);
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

  it("hides B after approval when external Talents are included", () => {
    const result = run(STEP_1, changed);
    expect(result.opportunities.map((o) => o.id)).not.toContain(B);
    expect(result.opportunities[0].id).toBe("tal_madalin_cirje");
    expect(result.hidden).toEqual({ unavailable: 1, exclusivity: 0, restriction: 0 });
  });
});

describe("if a juror asks", () => {
  const brandFixture = testData({
    talents: [
      { id: "tal_killa_fonic", segments: ["seg_a"], exclusive: [["brd_kolvano", "2026-09-01", "2027-08-31"]] },
      ...Array.from({ length: 10 }, (_, i) => ({ id: `tal_cand_${i}`, segments: ["seg_a"], reach: 1000 * (i + 1) })),
    ],
    brands: [
      { id: "brd_brizzo_fizz", categoryId: "cat_soft_drinks", segments: ["seg_a"] },
      { id: "brd_kolvano", categoryId: "cat_soft_drinks", segments: ["seg_a"] },
    ],
    projects: [
      { id: "prj_camp_a", type: "brand_campaign", brandId: "brd_brizzo_fizz", talents: [["tal_cand_0", "featured"]] },
      { id: "prj_camp_b", type: "brand_campaign", brandId: "brd_kolvano", talents: [["tal_killa_fonic", "featured"]] },
    ],
  });

  it("a Brand Anchor: Brizzo Fizz hides 1 person, Killa Fonic, under Exclusivity", () => {
    const result = run({ anchorType: "brand", anchorId: "brd_brizzo_fizz" }, brandFixture);
    expect(result.opportunities).toHaveLength(10);
    expect(result.hidden).toEqual({ unavailable: 0, exclusivity: 1, restriction: 0 });
    expect(result.opportunities.map((o) => o.id)).not.toContain("tal_killa_fonic");
  });

  it("a Brand Anchor: after the competitor's Exclusivity ends, nobody is hidden", () => {
    const later = { periodStart: "2027-09-01", periodEnd: "2027-09-30" };
    const result = run({ anchorType: "brand", anchorId: "brd_brizzo_fizz", ...later }, brandFixture);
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
  const brandData = testData({
    talents: [
      { id: "tal_1", segments: ["seg_a"], reach: 5000 },
      { id: "tal_2", segments: ["seg_a"], reach: 2000 },
    ],
    brands: [{ id: "brd_tavira_mobil", categoryId: "cat_telecom", segments: ["seg_a"] }],
    projects: [{ id: "prj_camp", type: "brand_campaign", brandId: "brd_tavira_mobil", talents: [["tal_1", "featured"]] }],
  });

  it.each<[string, QueryInput, ActiveData]>([
    ["talent", { anchorType: "talent", anchorId: "tal_antonia" }, data],
    ["project", { anchorType: "project", anchorId: "prj_testul_poligraf" }, data],
    ["brand", { anchorType: "brand", anchorId: "brd_tavira_mobil" }, brandData],
    ["genre", { anchorType: "genre", anchorId: "gen_trap" }, data],
    ["segment", { anchorType: "segment", anchorId: "seg_genz_urban_festivals" }, data],
  ])("%s", (_kind, input, activeData) => {
    const { opportunities } = run(input, activeData);
    expect(opportunities.length).toBeGreaterThan(0);
    // Step 6: score, then Reach (unknown counts as 0), then id.
    const order = opportunities.map((o) => [o.score, o.members[0].reach ?? 0, o.id] as const);
    const sortedOrder = [...order].sort((a, b) => b[0] - a[0] || b[1] - a[1] || (a[2] < b[2] ? -1 : 1));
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

describe("Testul Poligraf casting", () => {
  const anchor = { anchorType: "project", anchorId: "prj_testul_poligraf", roles: ["guest"] } satisfies QueryInput;
  const episodes = new Set(data.projects.filter((p) => p.parentId === anchor.anchorId).map((p) => p.id));
  const past = new Set(data.projectTalents.filter((r) => episodes.has(r.projectId)).map((r) => r.talentId));

  it.each(["people", "groups"] as const)("excludes past guests from %s even with a new partner", (resultType) => {
    const { opportunities } = run({ ...anchor, resultType });
    expect(past.has("tal_costi_max")).toBe(true);
    expect(opportunities.length).toBeGreaterThan(0);
    for (const { members } of opportunities) {
      expect(members.every((m) => !past.has(m.id))).toBe(true);
    }
  });

  it("puts a pair with repeated direct collaborations first", () => {
    const [first] = run({ ...anchor, resultType: "groups", groupSize: 2 }).opportunities;
    expect(first.id).toBe("tal_iraffael+tal_xslayder");
    expect(first.connectionPaths[0]).toMatchObject({ distance: 1, viaTalentId: null });
    expect(first.reasons.find((r) => r.component === "connection")?.points).toBe(20);
  });
});
