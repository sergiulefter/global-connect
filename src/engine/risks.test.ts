import { describe, expect, it } from "vitest";
import { indexData } from "./indexData";
import {
  daysBefore,
  opportunityRisks,
  overBudget,
  pairBrandConflicts,
  reachGap,
  recentCollaboration,
  targetBrandConflict,
} from "./risks";
import { testData, type TestData } from "./testData";

const TODAY = "2026-12-13";
const index = (data: TestData) => indexData(testData(data));

describe("daysBefore", () => {
  it("counts calendar days, over months, years and leap days", () => {
    expect(daysBefore("2026-12-13", 365)).toBe("2025-12-13");
    expect(daysBefore("2026-03-01", 1)).toBe("2026-02-28");
    expect(daysBefore("2024-03-01", 1)).toBe("2024-02-29");
    expect(daysBefore("2025-01-01", 365)).toBe("2024-01-02"); // 2024 has 366 days
    expect(daysBefore("2026-12-13", 0)).toBe("2026-12-13");
  });
});

describe("over_budget", () => {
  const data = index({
    talents: [{ id: "tal_a", fee: 6000 }, { id: "tal_b", fee: 2000 }, { id: "tal_no_fee" }],
  });

  it("the sum of the Fees is larger than the budget", () => {
    expect(overBudget(["tal_a"], 5000, data)).toEqual([
      { code: "over_budget", params: { talentIds: ["tal_a"], totalFee: 6000, budget: 5000 } },
    ]);
    expect(overBudget(["tal_a", "tal_b"], 7000, data)).toEqual([
      { code: "over_budget", params: { talentIds: ["tal_a", "tal_b"], totalFee: 8000, budget: 7000 } },
    ]);
  });

  it("a sum equal to the budget, or smaller, is no Risk", () => {
    expect(overBudget(["tal_a"], 6000, data)).toEqual([]);
    expect(overBudget(["tal_a", "tal_b"], 9000, data)).toEqual([]);
  });

  it("a missing Fee counts as 0", () => {
    expect(overBudget(["tal_no_fee"], 0, data)).toEqual([]);
    expect(overBudget(["tal_a", "tal_no_fee"], 5000, data)).toEqual([
      { code: "over_budget", params: { talentIds: ["tal_a", "tal_no_fee"], totalFee: 6000, budget: 5000 } },
    ]);
  });

  it("no budget, no Risk", () => {
    expect(overBudget(["tal_a"], null, data)).toEqual([]);
  });

  it("a budget of 0 is a budget", () => {
    expect(overBudget(["tal_b"], 0, data)).toHaveLength(1);
  });
});

describe("brand_category_conflict", () => {
  const data = index({
    brands: [
      { id: "brd_cola", categoryId: "cat_drinks" },
      { id: "brd_fizz", categoryId: "cat_drinks" },
      { id: "brd_zest", categoryId: "cat_drinks" },
      { id: "brd_bank", categoryId: "cat_banking" },
      { id: "brd_credit", categoryId: "cat_banking" },
    ],
    talents: ["tal_cola", "tal_cola_2", "tal_fizz", "tal_bank", "tal_many", "tal_none"].map((id) => ({ id })),
    projects: [
      { id: "prj_cola", type: "brand_campaign", brandId: "brd_cola", talents: ["tal_cola", "tal_many"] },
      { id: "prj_cola_2", type: "brand_campaign", brandId: "brd_cola", talents: ["tal_cola_2"] },
      { id: "prj_fizz", type: "brand_campaign", brandId: "brd_fizz", talents: ["tal_fizz"] },
      { id: "prj_zest", type: "brand_campaign", brandId: "brd_zest", talents: ["tal_many"] },
      { id: "prj_bank", type: "brand_campaign", brandId: "brd_bank", talents: ["tal_bank", "tal_many"] },
      { id: "prj_credit", type: "brand_campaign", brandId: "brd_credit", talents: ["tal_fizz"] },
    ],
  });

  describe("for a pair", () => {
    it("different Brands of the same Brand Category", () => {
      expect(pairBrandConflicts(["tal_fizz", "tal_cola"], data)).toEqual([
        {
          code: "brand_category_conflict",
          params: {
            talentIds: ["tal_fizz", "tal_cola"],
            brandIds: ["brd_cola", "brd_fizz"],
            categoryId: "cat_drinks",
          },
        },
      ]);
    });

    it("the same Brand is no conflict", () => {
      expect(pairBrandConflicts(["tal_cola", "tal_cola_2"], data)).toEqual([]);
    });

    it("Brands of different Brand Categories are no conflict", () => {
      expect(pairBrandConflicts(["tal_cola", "tal_bank"], data)).toEqual([]);
    });

    it("a Talent with no campaign is in no conflict", () => {
      expect(pairBrandConflicts(["tal_cola", "tal_none"], data)).toEqual([]);
      expect(pairBrandConflicts(["tal_none", "tal_none"], data)).toEqual([]);
    });

    it("lists every Brand in conflict, sorted by id", () => {
      // tal_many: cola and zest; tal_cola: cola. Zest competes with cola.
      expect(pairBrandConflicts(["tal_cola", "tal_many"], data)[0].params.brandIds).toEqual([
        "brd_cola",
        "brd_zest",
      ]);
      const drinks = pairBrandConflicts(["tal_many", "tal_fizz"], data).find(
        (r) => r.params.categoryId === "cat_drinks",
      );
      expect(drinks?.params.brandIds).toEqual(["brd_cola", "brd_fizz", "brd_zest"]);
    });

    it("one Risk per Brand Category, categories ascending", () => {
      // tal_many: drinks (cola, zest) and banking (bank). tal_fizz: drinks (fizz) and banking (credit).
      const risks = pairBrandConflicts(["tal_many", "tal_fizz"], data);
      expect(risks.map((r) => [r.params.categoryId, r.params.brandIds])).toEqual([
        ["cat_banking", ["brd_bank", "brd_credit"]],
        ["cat_drinks", ["brd_cola", "brd_fizz", "brd_zest"]],
      ]);
    });
  });

  describe("the Target case", () => {
    it("the Candidate has a campaign with a different Brand of the Target Brand's category", () => {
      expect(targetBrandConflict("tal_fizz", "brd_cola", data)).toEqual([
        {
          code: "brand_category_conflict",
          params: { talentIds: ["tal_fizz"], brandIds: ["brd_cola", "brd_fizz"], categoryId: "cat_drinks" },
        },
      ]);
    });

    it("the Target's Brand comes first, then the Candidate's conflicting Brands by id", () => {
      // tal_many worked for cola and zest. For fizz both compete; for zest only cola does.
      expect(targetBrandConflict("tal_many", "brd_fizz", data)[0].params.brandIds).toEqual([
        "brd_fizz",
        "brd_cola",
        "brd_zest",
      ]);
      expect(targetBrandConflict("tal_many", "brd_zest", data)[0].params.brandIds).toEqual([
        "brd_zest",
        "brd_cola",
      ]);
    });

    it("a campaign with the Target's own Brand is no conflict", () => {
      expect(targetBrandConflict("tal_cola", "brd_cola", data)).toEqual([]);
    });

    it("a campaign in another Brand Category is no conflict", () => {
      expect(targetBrandConflict("tal_bank", "brd_cola", data)).toEqual([]);
    });

    it("no Target Brand, no Risk", () => {
      expect(targetBrandConflict("tal_fizz", null, data)).toEqual([]);
    });
  });
});

describe("reach_gap", () => {
  const data = index({
    talents: [
      { id: "tal_big", reach: 1_000_000 },
      { id: "tal_tenth", reach: 100_000 },
      { id: "tal_small", reach: 99_999 },
      { id: "tal_zero", reach: 0 },
      { id: "tal_unknown" },
    ],
  });

  it("smaller / larger < 0.1, whichever comes first", () => {
    expect(reachGap(["tal_big", "tal_small"], data)).toEqual([
      { code: "reach_gap", params: { talentIds: ["tal_big", "tal_small"] } },
    ]);
    expect(reachGap(["tal_small", "tal_big"], data)).toHaveLength(1);
  });

  it("exactly 0.1 is no gap", () => {
    expect(reachGap(["tal_big", "tal_tenth"], data)).toEqual([]);
  });

  it("a Reach that is not known is no gap", () => {
    expect(reachGap(["tal_big", "tal_unknown"], data)).toEqual([]);
    expect(reachGap(["tal_unknown", "tal_unknown"], data)).toEqual([]);
  });

  it("a Reach of 0 is known: a gap with anyone above 0, none with another 0", () => {
    expect(reachGap(["tal_zero", "tal_small"], data)).toHaveLength(1);
    expect(reachGap(["tal_zero", "tal_zero"], data)).toEqual([]);
  });
});

describe("recent_collaboration", () => {
  const shared = (startDate: string, id = "prj_1") => ({ id, startDate, talents: ["tal_a", "tal_b"] });
  const riskFor = (projects: TestData["projects"]) =>
    recentCollaboration(["tal_a", "tal_b"], TODAY, index({ talents: [{ id: "tal_a" }, { id: "tal_b" }, { id: "tal_c" }], projects }));

  it("a shared Project dated within 365 days before today", () => {
    expect(riskFor([shared("2026-06-01")])).toEqual([
      { code: "recent_collaboration", params: { talentIds: ["tal_a", "tal_b"], projectId: "prj_1" } },
    ]);
  });

  it("both ends are included: today minus 365 days, and today", () => {
    expect(riskFor([shared("2025-12-13")])).toHaveLength(1);
    expect(riskFor([shared(TODAY)])).toHaveLength(1);
  });

  it("a day earlier than the window, or a Project dated after today, is no Risk", () => {
    expect(riskFor([shared("2025-12-12")])).toEqual([]);
    expect(riskFor([shared("2026-12-14")])).toEqual([]);
    expect(riskFor([shared("2027-03-01")])).toEqual([]);
  });

  it("a recent Project the two do not share is no Risk", () => {
    expect(riskFor([{ id: "prj_1", startDate: "2026-06-01", talents: ["tal_a", "tal_c"] }])).toEqual([]);
    expect(riskFor([])).toEqual([]);
  });

  it("of several, the most recent in the window; ties to the smallest id", () => {
    const risks = riskFor([
      shared("2026-02-01", "prj_early"),
      shared("2026-09-01", "prj_late_b"),
      shared("2026-09-01", "prj_late_a"),
      shared("2027-01-01", "prj_future"),
      shared("2020-01-01", "prj_old"),
    ]);
    expect(risks).toHaveLength(1);
    expect(risks[0].params.projectId).toBe("prj_late_a");
  });
});

describe("opportunityRisks", () => {
  const data = index({
    brands: [{ id: "brd_cola" }, { id: "brd_fizz" }],
    talents: [
      { id: "tal_c", fee: 9000, reach: 1000 },
      { id: "tal_m1", reach: 500_000 },
      { id: "tal_m2", reach: 900_000 },
    ],
    projects: [
      { id: "prj_fizz", type: "brand_campaign", brandId: "brd_fizz", talents: ["tal_c"] },
      { id: "prj_cola", type: "brand_campaign", brandId: "brd_cola", talents: ["tal_m2"] },
      { id: "prj_1", startDate: "2026-10-01", talents: ["tal_c", "tal_m1"] },
      { id: "prj_2", startDate: "2026-11-01", talents: ["tal_c", "tal_m2"] },
    ],
  });
  const pairs = [["tal_c", "tal_m1"], ["tal_c", "tal_m2"]] as const;

  it("lists the Risks in the order of the table; within a code by pair, the Target case last", () => {
    const risks = opportunityRisks(
      {
        payableIds: ["tal_c"],
        pairs,
        budget: 5000,
        targetCase: { candidateId: "tal_c", brandId: "brd_cola" },
        today: TODAY,
      },
      data,
    );
    expect(risks.map((r) => [r.code, r.params.talentIds])).toEqual([
      ["over_budget", ["tal_c"]],
      ["brand_category_conflict", ["tal_c", "tal_m2"]],
      ["brand_category_conflict", ["tal_c"]],
      ["reach_gap", ["tal_c", "tal_m1"]],
      ["reach_gap", ["tal_c", "tal_m2"]],
      ["recent_collaboration", ["tal_c", "tal_m1"]],
      ["recent_collaboration", ["tal_c", "tal_m2"]],
    ]);
  });

  it("each code at most once per compared pair", () => {
    const risks = opportunityRisks(
      { payableIds: ["tal_c"], pairs, budget: null, targetCase: null, today: TODAY },
      data,
    );
    const keys = risks.map((r) => `${r.code}:${r.params.talentIds.join("+")}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(risks.some((r) => r.code === "over_budget")).toBe(false);
  });

  it("no pairs and no budget: no Risks", () => {
    expect(
      opportunityRisks({ payableIds: ["tal_c"], pairs: [], budget: null, targetCase: null, today: TODAY }, data),
    ).toEqual([]);
  });
});
