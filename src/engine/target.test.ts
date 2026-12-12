import { describe, expect, it } from "vitest";
import { fillQueryDefaults, type QueryInput } from "../shared/query";
import { indexData } from "./indexData";
import { buildTarget } from "./target";
import { testData } from "./testData";

const data = testData({
  talents: [
    { id: "tal_a", genres: ["gen_pop", "gen_dance"], segments: ["seg_1"], platforms: ["tiktok"], skills: ["skl_x"], roles: ["lead"] },
    { id: "tal_host" },
    { id: "tal_cohost" },
    { id: "tal_bare" },
  ],
  brands: [{ id: "brd_b", segments: ["seg_2", "seg_3"] }, { id: "brd_campaign" }],
  projects: [
    {
      id: "prj_series",
      type: "video_series",
      genres: ["gen_comedy"],
      segments: ["seg_1", "seg_2"],
      platforms: ["youtube"],
      skills: ["skl_improv", "skl_interview"],
      openRoles: [["guest", 2], ["co_host", 1]],
      talents: [["tal_host", "host"], ["tal_cohost", "co_host"]],
      budget: 5000,
    },
    { id: "prj_campaign", type: "brand_campaign", brandId: "brd_campaign", budget: 900 },
    { id: "prj_bare", type: "film" },
  ],
});
const index = indexData(data);
const target = (input: QueryInput) => buildTarget(fillQueryDefaults(input), index);

describe("buildTarget: one test per column of the Target table", () => {
  it("talent: its Genres, Audience Segments and Platforms; the Team is the Talent", () => {
    expect(target({ anchorType: "talent", anchorId: "tal_a" })).toEqual({
      genres: new Set(["gen_pop", "gen_dance"]),
      segments: new Set(["seg_1"]),
      platforms: new Set(["tiktok"]),
      skills: null,
      roles: null,
      team: ["tal_a"],
      brandId: null,
      projectType: null,
      budget: null,
    });
  });

  it("project: every part, from the Project", () => {
    expect(target({ anchorType: "project", anchorId: "prj_series" })).toEqual({
      genres: new Set(["gen_comedy"]),
      segments: new Set(["seg_1", "seg_2"]),
      platforms: new Set(["youtube"]),
      skills: new Set(["skl_improv", "skl_interview"]),
      roles: new Set(["guest", "co_host"]),
      team: ["tal_cohost", "tal_host"],
      brandId: null,
      projectType: "video_series",
      budget: 5000,
    });
  });

  it("project: its Brand is the Target's brandId", () => {
    const campaign = target({ anchorType: "project", anchorId: "prj_campaign" });
    expect(campaign.brandId).toBe("brd_campaign");
    expect(campaign.projectType).toBe("brand_campaign");
    expect(campaign.budget).toBe(900);
  });

  it("brand: its Audience Segments, the Brand, and projectType brand_campaign", () => {
    expect(target({ anchorType: "brand", anchorId: "brd_b" })).toEqual({
      genres: null,
      segments: new Set(["seg_2", "seg_3"]),
      platforms: null,
      skills: null,
      roles: null,
      team: [],
      brandId: "brd_b",
      projectType: "brand_campaign",
      budget: null,
    });
  });

  it("genre: that Genre only", () => {
    expect(target({ anchorType: "genre", anchorId: "gen_pop" })).toEqual({
      genres: new Set(["gen_pop"]),
      segments: null,
      platforms: null,
      skills: null,
      roles: null,
      team: [],
      brandId: null,
      projectType: null,
      budget: null,
    });
  });

  it("segment: that Audience Segment only", () => {
    expect(target({ anchorType: "segment", anchorId: "seg_1" })).toEqual({
      genres: null,
      segments: new Set(["seg_1"]),
      platforms: null,
      skills: null,
      roles: null,
      team: [],
      brandId: null,
      projectType: null,
      budget: null,
    });
  });

  it("no Anchor: every part is not set", () => {
    expect(target({})).toEqual({
      genres: null,
      segments: null,
      platforms: null,
      skills: null,
      roles: null,
      team: [],
      brandId: null,
      projectType: null,
      budget: null,
    });
  });
});

describe("buildTarget: projectType and budget of the Query", () => {
  it("replace the Anchor Project's", () => {
    const replaced = target({
      anchorType: "project",
      anchorId: "prj_series",
      projectType: "film",
      budget: 100,
    });
    expect(replaced.projectType).toBe("film");
    expect(replaced.budget).toBe(100);
  });

  it("replace the brand_campaign of a Brand Anchor", () => {
    expect(target({ anchorType: "brand", anchorId: "brd_b", projectType: "live_show" }).projectType).toBe("live_show");
  });

  it("are the only parts set when there is no Anchor", () => {
    const noAnchor = target({ projectType: "video_series", budget: 3000 });
    expect(noAnchor.projectType).toBe("video_series");
    expect(noAnchor.budget).toBe(3000);
    expect(noAnchor.genres).toBeNull();
  });

  it("a budget of 0 in the Query still replaces the Project's", () => {
    expect(target({ anchorType: "project", anchorId: "prj_series", budget: 0 }).budget).toBe(0);
  });
});

describe("buildTarget: edges", () => {
  it("an empty list is not set: a Project with nothing attached", () => {
    expect(target({ anchorType: "project", anchorId: "prj_bare" })).toEqual({
      genres: null,
      segments: null,
      platforms: null,
      skills: null,
      roles: null,
      team: [],
      brandId: null,
      projectType: "film",
      budget: null,
    });
  });

  it("an empty list is not set: a Talent and a Brand with nothing attached", () => {
    const talent = target({ anchorType: "talent", anchorId: "tal_bare" });
    expect([talent.genres, talent.segments, talent.platforms]).toEqual([null, null, null]);
    expect(talent.team).toEqual(["tal_bare"]);
    expect(target({ anchorType: "brand", anchorId: "brd_campaign" }).segments).toBeNull();
  });

  it("refuses an Anchor id that is not in Active Data", () => {
    expect(() => target({ anchorType: "talent", anchorId: "tal_none" })).toThrow(/Unknown Talent id/);
    expect(() => target({ anchorType: "project", anchorId: "tal_a" })).toThrow(/Unknown Project id/);
    expect(() => target({ anchorType: "brand", anchorId: "brd_none" })).toThrow(/Unknown Brand id/);
  });
});
