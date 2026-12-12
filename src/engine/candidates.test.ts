import { describe, expect, it } from "vitest";
import type { ActiveData } from "../shared/activeData";
import { fillQueryDefaults, type QueryInput } from "../shared/query";
import { selectCandidates } from "./candidates";
import { indexData } from "./indexData";
import { buildTarget } from "./target";
import { testData, type TestData } from "./testData";

const TODAY = "2026-12-13";

function select(data: ActiveData, input: QueryInput, today = TODAY) {
  const query = fillQueryDefaults(input);
  const index = indexData(data);
  return selectCandidates(query, buildTarget(query, index), index, today);
}

const NOTHING_HIDDEN = { unavailable: 0, exclusivity: 0, restriction: 0 };
const ids = (...list: string[]) => list.map((id) => ({ id }));

describe("selectCandidates: with no rule in play", () => {
  it("returns every Talent, ascending by id, and hides nothing", () => {
    const data = testData({ talents: ids("tal_c", "tal_a", "tal_b") });
    expect(select(data, {})).toEqual({
      ids: ["tal_a", "tal_b", "tal_c"],
      hidden: NOTHING_HIDDEN,
      anchorUnavailable: false,
    });
  });
});

describe("rule 1: the Talents attached to the Anchor", () => {
  it("removes a Talent Anchor, with people and with groups", () => {
    const data = testData({ talents: ids("tal_a", "tal_b", "tal_c") });
    expect(select(data, { anchorType: "talent", anchorId: "tal_b" }).ids).toEqual(["tal_a", "tal_c"]);
    const groups = select(data, { anchorType: "talent", anchorId: "tal_b", resultType: "groups" });
    expect(groups.ids).toEqual(["tal_a", "tal_c"]);
  });

  const series = (returningGuests: boolean): TestData => ({
    talents: ids("tal_host", "tal_guest", "tal_other_series_guest", "tal_new"),
    projects: [
      { id: "prj_series", type: "video_series", returningGuests, talents: [["tal_host", "host"]] },
      { id: "prj_ep1", type: "episode", parentId: "prj_series", talents: [["tal_host", "host"], "tal_guest"] },
      { id: "prj_other", type: "video_series", talents: [["tal_host", "host"]] },
      { id: "prj_other_ep", type: "episode", parentId: "prj_other", talents: ["tal_other_series_guest"] },
    ],
  });

  it("removes the Talents on an Anchor Project", () => {
    const result = select(testData(series(true)), { anchorType: "project", anchorId: "prj_series" });
    expect(result.ids).toEqual(["tal_guest", "tal_new", "tal_other_series_guest"]);
  });

  it("removes the past guests of a series without Returning Guests, and counts none as hidden", () => {
    const result = select(testData(series(false)), { anchorType: "project", anchorId: "prj_series" });
    expect(result.ids).toEqual(["tal_new", "tal_other_series_guest"]);
    expect(result.hidden).toEqual(NOTHING_HIDDEN);
  });

  it("keeps the past guests when the Anchor is not a video_series, whatever returningGuests says", () => {
    const data = testData({
      talents: ids("tal_headliner", "tal_edition_act"),
      projects: [
        { id: "prj_festival", type: "festival", returningGuests: false, talents: ["tal_headliner"] },
        { id: "prj_edition", type: "live_show", parentId: "prj_festival", talents: ["tal_edition_act"] },
      ],
    });
    expect(select(data, { anchorType: "project", anchorId: "prj_festival" }).ids).toEqual(["tal_edition_act"]);
  });

  it("removes only the Talents on the episode when the Anchor is an episode", () => {
    const result = select(testData(series(false)), { anchorType: "project", anchorId: "prj_ep1" });
    expect(result.ids).toEqual(["tal_new", "tal_other_series_guest"]);
  });
});

describe("rules 2 and 3: excludeTalentIds and includeExternal", () => {
  const data = testData({
    talents: [{ id: "tal_a" }, { id: "tal_b" }, { id: "tal_ext", isExternal: true }],
  });

  it("rule 2: never includes a Talent in excludeTalentIds", () => {
    expect(select(data, { excludeTalentIds: ["tal_b"] }).ids).toEqual(["tal_a", "tal_ext"]);
  });

  it("rule 3: removes External Talents only when includeExternal is false", () => {
    expect(select(data, {}).ids).toContain("tal_ext");
    expect(select(data, { includeExternal: false }).ids).toEqual(["tal_a", "tal_b"]);
  });
});

describe("rule 4: the list filters", () => {
  const data = testData({
    talents: [
      {
        id: "tal_full",
        type: "youtuber",
        divisionId: "div_x",
        genres: ["gen_pop", "gen_trap"],
        segments: ["seg_1"],
        skills: ["skl_a", "skl_b"],
        roles: ["guest", "host"],
        platforms: ["youtube"],
        energyLevel: "high",
        communicationStyle: "comic",
      },
      { id: "tal_plain", type: "singer", divisionId: "div_y" },
    ],
  });
  const only = (input: QueryInput) => select(data, input).ids;

  it.each<[string, QueryInput]>([
    ["talentTypes", { talentTypes: ["youtuber", "host"] }],
    ["divisionIds", { divisionIds: ["div_x"] }],
    ["genreIds: at least one", { genreIds: ["gen_trap", "gen_folk"] }],
    ["audienceSegmentIds: at least one", { audienceSegmentIds: ["seg_9", "seg_1"] }],
    ["skillIds: every one", { skillIds: ["skl_a", "skl_b"] }],
    ["roles: at least one", { roles: ["mentor", "host"] }],
    ["platforms: at least one", { platforms: ["tv", "youtube"] }],
    ["energyLevels", { energyLevels: ["high"] }],
    ["communicationStyles", { communicationStyles: ["comic", "mixed"] }],
  ])("%s keeps the Talent that passes and removes the one that fails", (_name, input) => {
    expect(only(input)).toEqual(["tal_full"]);
  });

  it("skillIds removes a Talent that has only some of the Skills", () => {
    expect(only({ skillIds: ["skl_a", "skl_c"] })).toEqual([]);
  });

  it("a Persona filter removes a Talent whose Persona field is empty", () => {
    expect(only({ energyLevels: ["low", "medium", "high"] })).toEqual(["tal_full"]);
  });

  it("an empty list means no rule", () => {
    expect(only({})).toEqual(["tal_full", "tal_plain"]);
  });

  it("several filters must all pass", () => {
    expect(only({ talentTypes: ["youtuber"], divisionIds: ["div_y"] })).toEqual([]);
  });
});

describe("rule 5: Genre and Segment Anchors", () => {
  const data = testData({
    talents: [
      { id: "tal_pop", genres: ["gen_pop"], segments: ["seg_1"] },
      { id: "tal_trap", genres: ["gen_trap"], segments: ["seg_2"] },
      { id: "tal_none" },
    ],
  });

  it("a Genre Anchor keeps only the Talents with that Genre", () => {
    expect(select(data, { anchorType: "genre", anchorId: "gen_pop" }).ids).toEqual(["tal_pop"]);
  });

  it("a Segment Anchor keeps only the Talents with that Audience Segment", () => {
    expect(select(data, { anchorType: "segment", anchorId: "seg_2" }).ids).toEqual(["tal_trap"]);
  });
});

describe("rule 6: unavailability in the Query's period", () => {
  const data = testData({
    talents: [
      { id: "tal_before", unavailable: [["2026-12-01", "2026-12-31"]] },
      { id: "tal_ends_first_day", unavailable: [["2026-12-20", "2027-01-01"]] },
      { id: "tal_starts_last_day", unavailable: [["2027-01-31", "2027-02-10"]] },
      { id: "tal_inside", unavailable: [["2027-01-10", "2027-01-12"]] },
      { id: "tal_around", unavailable: [["2026-11-01", "2027-03-01"]] },
      { id: "tal_after", unavailable: [["2027-02-01", "2027-02-02"]] },
      { id: "tal_two_periods", unavailable: [["2026-01-01", "2026-01-02"], ["2027-01-05", "2027-01-05"]] },
      { id: "tal_free" },
    ],
  });
  const january: QueryInput = { periodStart: "2027-01-01", periodEnd: "2027-01-31" };

  it("removes and counts every Talent whose unavailability overlaps, ends included", () => {
    const result = select(data, january);
    expect(result.ids).toEqual(["tal_after", "tal_before", "tal_free"]);
    expect(result.hidden).toEqual({ unavailable: 5, exclusivity: 0, restriction: 0 });
  });

  it("does nothing without a period, even for a Talent unavailable today", () => {
    const result = select(data, {}, "2026-12-13");
    expect(result.ids).toContain("tal_before");
    expect(result.hidden).toEqual(NOTHING_HIDDEN);
  });

  it("does not count a Talent that an earlier rule already removed", () => {
    const result = select(data, { ...january, excludeTalentIds: ["tal_inside", "tal_around"] });
    expect(result.hidden.unavailable).toBe(3);
  });
});

describe("rule 7: Exclusivity with a competing Brand", () => {
  const data = testData({
    brands: [
      { id: "brd_cola", categoryId: "cat_drinks" },
      { id: "brd_fizz", categoryId: "cat_drinks" },
      { id: "brd_bank", categoryId: "cat_banking" },
    ],
    talents: [
      { id: "tal_competitor", exclusive: [["brd_fizz", "2026-01-01", "2026-12-31"]] },
      { id: "tal_holder", exclusive: [["brd_cola", "2026-01-01", "2026-12-31"]] },
      { id: "tal_other_category", exclusive: [["brd_bank", "2026-01-01", "2026-12-31"]] },
      { id: "tal_ended", exclusive: [["brd_fizz", "2026-01-01", "2026-12-12"]] },
      { id: "tal_starts_january", exclusive: [["brd_fizz", "2027-01-15", "2027-06-30"]] },
      { id: "tal_free" },
    ],
    projects: [
      { id: "prj_cola_campaign", type: "brand_campaign", brandId: "brd_cola" },
      { id: "prj_no_brand", type: "film" },
    ],
  });

  it("with a Brand Anchor and no period, checks the single day today", () => {
    const result = select(data, { anchorType: "brand", anchorId: "brd_cola" });
    expect(result.ids).toEqual([
      "tal_ended",
      "tal_free",
      "tal_holder",
      "tal_other_category",
      "tal_starts_january",
    ]);
    expect(result.hidden).toEqual({ unavailable: 0, exclusivity: 1, restriction: 0 });
  });

  it("with a period, checks the period instead of today", () => {
    const january = { periodStart: "2027-01-01", periodEnd: "2027-01-31" };
    const result = select(data, { anchorType: "brand", anchorId: "brd_cola", ...january });
    expect(result.ids).toEqual(["tal_competitor", "tal_ended", "tal_free", "tal_holder", "tal_other_category"]);
    expect(result.hidden.exclusivity).toBe(1);
  });

  it("applies to a Project Anchor that has a Brand", () => {
    const result = select(data, { anchorType: "project", anchorId: "prj_cola_campaign" });
    expect(result.ids).not.toContain("tal_competitor");
    expect(result.hidden.exclusivity).toBe(1);
  });

  it("does nothing when the Target has no Brand", () => {
    const result = select(data, { anchorType: "project", anchorId: "prj_no_brand" });
    expect(result.ids).toContain("tal_competitor");
    expect(result.hidden).toEqual(NOTHING_HIDDEN);
  });
});

describe("rule 8: Restrictions with the Team", () => {
  const data = testData({
    talents: ids("tal_anchor", "tal_host", "tal_restricted", "tal_restricted_with_host", "tal_free"),
    restrictions: [
      ["tal_restricted", "tal_anchor"],
      ["tal_host", "tal_restricted_with_host"],
      ["tal_free", "tal_restricted"],
    ],
    projects: [{ id: "prj_show", type: "video_series", talents: [["tal_host", "host"]] }],
  });

  it("with people, removes and counts a Talent restricted with a Talent Anchor", () => {
    const result = select(data, { anchorType: "talent", anchorId: "tal_anchor" });
    expect(result.ids).toEqual(["tal_free", "tal_host", "tal_restricted_with_host"]);
    expect(result.hidden).toEqual({ unavailable: 0, exclusivity: 0, restriction: 1 });
  });

  it("with people, removes a Talent restricted with a Talent on the Anchor Project", () => {
    const result = select(data, { anchorType: "project", anchorId: "prj_show" });
    expect(result.ids).toEqual(["tal_anchor", "tal_free", "tal_restricted"]);
    expect(result.hidden.restriction).toBe(1);
  });

  it("with groups, removes nobody here: step 3 drops the restricted groups", () => {
    const result = select(data, { anchorType: "talent", anchorId: "tal_anchor", resultType: "groups" });
    expect(result.ids).toContain("tal_restricted");
    expect(result.hidden).toEqual(NOTHING_HIDDEN);
  });
});

describe("the hidden counts follow the order of the rules", () => {
  it("counts a Talent once, under the first of rules 6, 7 and 8 that removes it", () => {
    const data = testData({
      brands: [{ id: "brd_cola" }, { id: "brd_fizz" }],
      talents: [
        {
          id: "tal_all_three",
          unavailable: [["2027-01-01", "2027-01-02"]],
          exclusive: [["brd_fizz", "2026-01-01", "2027-12-31"]],
        },
        { id: "tal_exclusive_and_restricted", exclusive: [["brd_fizz", "2026-01-01", "2027-12-31"]] },
        { id: "tal_restricted_only" },
        { id: "tal_lead" },
      ],
      restrictions: [
        ["tal_all_three", "tal_lead"],
        ["tal_exclusive_and_restricted", "tal_lead"],
        ["tal_restricted_only", "tal_lead"],
      ],
      projects: [{ id: "prj_campaign", type: "brand_campaign", brandId: "brd_cola", talents: ["tal_lead"] }],
    });
    const result = select(data, {
      anchorType: "project",
      anchorId: "prj_campaign",
      periodStart: "2027-01-01",
      periodEnd: "2027-01-31",
    });
    expect(result.ids).toEqual([]);
    expect(result.hidden).toEqual({ unavailable: 1, exclusivity: 1, restriction: 1 });
  });
});

describe("anchor_unavailable", () => {
  const data = testData({
    talents: [{ id: "tal_anchor", unavailable: [["2027-01-10", "2027-01-20"]] }, { id: "tal_b" }],
  });
  const anchor: QueryInput = { anchorType: "talent", anchorId: "tal_anchor" };

  it("a Talent Anchor unavailable in the period gives no Candidates", () => {
    const result = select(data, { ...anchor, periodStart: "2027-01-20", periodEnd: "2027-02-01" });
    expect(result).toEqual({ ids: [], hidden: NOTHING_HIDDEN, anchorUnavailable: true });
  });

  it("does not apply outside the period or without a period", () => {
    const later = select(data, { ...anchor, periodStart: "2027-01-21", periodEnd: "2027-02-01" });
    expect(later.anchorUnavailable).toBe(false);
    expect(later.ids).toEqual(["tal_b"]);
    expect(select(data, anchor, "2027-01-15").anchorUnavailable).toBe(false);
  });
});
