import { describe, expect, it } from "vitest";
import { fillQueryDefaults, type QueryInput } from "../shared/query";
import { runEngine } from "./engine";
import { testData, type TestData } from "./testData";

// Each Unknown, through the whole Engine, for Result Type `people`.

const TODAY = "2026-12-13";
const JANUARY = { periodStart: "2027-01-01", periodEnd: "2027-01-31" };

function unknownsOf(data: TestData, input: QueryInput, candidateId: string) {
  const result = runEngine(fillQueryDefaults(input), testData(data), TODAY);
  const opportunity = result.opportunities.find((o) => o.id === candidateId);
  if (opportunity === undefined) throw new Error(`No Opportunity for ${candidateId}`);
  return opportunity.unknowns;
}

describe("availability_not_checked", () => {
  const data: TestData = { talents: [{ id: "tal_c" }], projects: [{ id: "prj_p" }] };
  const anchor: QueryInput = { anchorType: "project", anchorId: "prj_p" };

  it("is raised when the Query has no period, with no params", () => {
    expect(unknownsOf(data, anchor, "tal_c")).toEqual([{ code: "availability_not_checked", params: {} }]);
  });

  it("is not raised when the Query has a period", () => {
    expect(unknownsOf(data, { ...anchor, ...JANUARY }, "tal_c")).toEqual([]);
  });
});

describe("fee_missing", () => {
  const data: TestData = {
    talents: [{ id: "tal_no_fee" }, { id: "tal_fee", fee: 100 }, { id: "tal_anchor_no_fee" }],
    projects: [{ id: "prj_budget", budget: 5000 }, { id: "prj_no_budget" }],
  };
  const withBudget: QueryInput = { anchorType: "project", anchorId: "prj_budget", ...JANUARY };

  it("is raised when the Target has a budget and the Talent has no Fee", () => {
    expect(unknownsOf(data, withBudget, "tal_no_fee")).toEqual([
      { code: "fee_missing", params: { talentId: "tal_no_fee" } },
    ]);
  });

  it("is not raised for a Talent with a Fee", () => {
    expect(unknownsOf(data, withBudget, "tal_fee")).toEqual([]);
  });

  it("is not raised when the Target has no budget", () => {
    const noBudget: QueryInput = { anchorType: "project", anchorId: "prj_no_budget", ...JANUARY };
    expect(unknownsOf(data, noBudget, "tal_no_fee")).toEqual([]);
  });

  it("the Query's budget counts as the Target's budget, also when it is 0", () => {
    const fromQuery: QueryInput = { anchorType: "project", anchorId: "prj_no_budget", ...JANUARY, budget: 0 };
    expect(unknownsOf(data, fromQuery, "tal_no_fee")).toEqual([
      { code: "fee_missing", params: { talentId: "tal_no_fee" } },
    ]);
  });

  it("is never raised for a Talent Anchor: its Fee is not part of the sum", () => {
    const talentAnchor: QueryInput = { anchorType: "talent", anchorId: "tal_anchor_no_fee", ...JANUARY, budget: 5000 };
    // The Anchor has no Audience Segment either; that Unknown is not what is tested here.
    const feeMissing = (candidateId: string) =>
      unknownsOf(data, talentAnchor, candidateId).filter((u) => u.code === "fee_missing");
    expect(feeMissing("tal_fee")).toEqual([]);
    expect(feeMissing("tal_no_fee")).toEqual([{ code: "fee_missing", params: { talentId: "tal_no_fee" } }]);
  });
});

describe("audience_missing", () => {
  const data: TestData = {
    talents: [
      { id: "tal_no_segments" },
      { id: "tal_segments", segments: ["s1"] },
      { id: "tal_anchor", segments: ["s1", "s2"] },
      { id: "tal_anchor_no_segments" },
    ],
    projects: [{ id: "prj_p", segments: ["s1"] }, { id: "prj_no_segments" }],
  };

  it("is raised for a Candidate with no Audience Segment when audience is scored", () => {
    // Not with a Segment Anchor: it keeps only the Talents that have that segment.
    for (const anchor of [
      { anchorType: "project", anchorId: "prj_p" },
      { anchorType: "talent", anchorId: "tal_anchor" },
    ] as const) {
      expect(unknownsOf(data, { ...anchor, ...JANUARY }, "tal_no_segments")).toEqual([
        { code: "audience_missing", params: { talentId: "tal_no_segments" } },
      ]);
    }
  });

  it("is not raised for a Candidate with Audience Segments", () => {
    expect(unknownsOf(data, { anchorType: "project", anchorId: "prj_p", ...JANUARY }, "tal_segments")).toEqual([]);
  });

  it("is not raised for a Candidate when audience is not part of the question", () => {
    const noSegments: QueryInput = { anchorType: "project", anchorId: "prj_no_segments", ...JANUARY };
    expect(unknownsOf(data, noSegments, "tal_no_segments")).toEqual([]);
  });

  it("is raised for a Talent Anchor with no Audience Segment, on every card, and not for the Candidate", () => {
    const anchor: QueryInput = { anchorType: "talent", anchorId: "tal_anchor_no_segments", ...JANUARY };
    const expected = [{ code: "audience_missing", params: { talentId: "tal_anchor_no_segments" } }];
    expect(unknownsOf(data, anchor, "tal_segments")).toEqual(expected);
    expect(unknownsOf(data, anchor, "tal_no_segments")).toEqual(expected);
  });
});

describe("the order of the Unknowns", () => {
  it("audience_missing, then fee_missing, then availability_not_checked", () => {
    const data: TestData = { talents: [{ id: "tal_c" }], projects: [{ id: "prj_p", segments: ["s1"], budget: 100 }] };
    expect(unknownsOf(data, { anchorType: "project", anchorId: "prj_p" }, "tal_c")).toEqual([
      { code: "audience_missing", params: { talentId: "tal_c" } },
      { code: "fee_missing", params: { talentId: "tal_c" } },
      { code: "availability_not_checked", params: {} },
    ]);
  });
});
