import { describe, expect, it } from "vitest";
import { experienceExample, hasExperience } from "./experience";
import { indexData } from "./indexData";
import { testData } from "./testData";

const index = indexData(
  testData({
    talents: ["tal_host", "tal_guest_here", "tal_guest_elsewhere", "tal_singer", "tal_edition_act", "tal_new"].map(
      (id) => ({ id }),
    ),
    projects: [
      { id: "prj_series", type: "video_series", talents: [["tal_host", "host"]] },
      { id: "prj_series_ep", type: "episode", parentId: "prj_series", talents: ["tal_guest_here"] },
      { id: "prj_other_series", type: "video_series" },
      { id: "prj_other_ep", type: "episode", parentId: "prj_other_series", talents: ["tal_guest_elsewhere"] },
      { id: "prj_song", type: "song", talents: ["tal_singer"] },
      { id: "prj_festival", type: "festival" },
      { id: "prj_edition", type: "live_show", parentId: "prj_festival", talents: ["tal_edition_act"] },
    ],
  }),
);

describe("hasExperience", () => {
  it("a Project of that type counts", () => {
    expect(hasExperience("tal_host", "video_series", null, index)).toBe(true);
    expect(hasExperience("tal_singer", "song", null, index)).toBe(true);
  });

  it("a Project of another type does not", () => {
    expect(hasExperience("tal_singer", "video_series", null, index)).toBe(false);
    expect(hasExperience("tal_new", "song", null, index)).toBe(false);
  });

  it("an episode counts as a Project of its Parent Project's type", () => {
    expect(hasExperience("tal_guest_elsewhere", "video_series", null, index)).toBe(true);
  });

  it("an episode still counts as an episode", () => {
    expect(hasExperience("tal_guest_elsewhere", "episode", null, index)).toBe(true);
  });

  it("any child counts as its parent: an edition of a festival is festival experience", () => {
    expect(hasExperience("tal_edition_act", "festival", null, index)).toBe(true);
    expect(hasExperience("tal_edition_act", "live_show", null, index)).toBe(true);
    expect(hasExperience("tal_edition_act", "video_series", null, index)).toBe(false);
  });

  it("a child of the Anchor Project is the Anchor Project: an edition of the Anchor festival does not count", () => {
    expect(hasExperience("tal_edition_act", "festival", "prj_festival", index)).toBe(false);
    expect(hasExperience("tal_edition_act", "live_show", "prj_festival", index)).toBe(false);
  });

  it("the parent of an Anchor that is a child still counts: only the Anchor and its children are left out", () => {
    // The Anchor is one episode; the guest's other work on that series is elsewhere.
    expect(hasExperience("tal_guest_here", "episode", "prj_other_ep", index)).toBe(true);
    expect(hasExperience("tal_guest_elsewhere", "episode", "prj_other_ep", index)).toBe(false);
  });

  it("the Anchor Project does not count", () => {
    expect(hasExperience("tal_host", "video_series", "prj_series", index)).toBe(false);
    expect(hasExperience("tal_host", "video_series", "prj_other_series", index)).toBe(true);
  });

  it("the episodes of the Anchor Project do not count, as a series or as episodes", () => {
    expect(hasExperience("tal_guest_here", "video_series", "prj_series", index)).toBe(false);
    expect(hasExperience("tal_guest_here", "episode", "prj_series", index)).toBe(false);
    expect(hasExperience("tal_guest_here", "video_series", "prj_other_series", index)).toBe(true);
  });
});

describe("experienceExample", () => {
  const dated = indexData(
    testData({
      talents: [{ id: "tal_a" }, { id: "tal_none" }],
      projects: [
        { id: "prj_old", type: "song", startDate: "2024-01-01", talents: ["tal_a"] },
        { id: "prj_tie_b", type: "song", startDate: "2025-06-01", talents: ["tal_a"] },
        { id: "prj_tie_a", type: "song", startDate: "2025-06-01", talents: ["tal_a"] },
        { id: "prj_planned", type: "song", status: "proposed", startDate: "2027-01-01", talents: ["tal_a"] },
      ],
    }),
    "2026-12-13",
  );

  it("returns the most recent realized qualifying Project, breaking ties by smallest id", () => {
    expect(experienceExample("tal_a", "song", null, dated)).toBe("prj_tie_a");
    expect(experienceExample("tal_none", "song", null, dated)).toBeNull();
  });
});
