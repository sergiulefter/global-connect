import { describe, expect, it } from "vitest";
import { fillQueryDefaults, type TalentProjectRequest } from "../shared/query";
import { runEngine } from "./engine";
import { testData } from "./testData";

const data = testData({
  talents: ["a", "b", "c", "d"].map((id) => ({ id })),
  projects: [
    { id: "song", talents: [["a", "lead"], ["b", "featured"], ["c", "producer"]] },
    { id: "video", type: "music_video", parentId: "song", talents: [["a", "lead"], ["b", "featured"]] },
    { id: "copy", type: "music_video", talents: [["a", "lead"], ["b", "featured"]] },
    { id: "other", startDate: "2025-01-01", talents: [["a", "lead"], ["b", "producer"]] },
    { id: "proposed", status: "proposed", talents: ["a", "d"] },
    { id: "future", status: "active", startDate: "2027-01-01", talents: ["a", "d"] },
    { id: "series", type: "video_series", talents: ["a", "d"] },
    { id: "season", type: "video_series", parentId: "series" },
    { id: "episode", type: "episode", parentId: "season", talents: ["a", ["b", "host"]] },
    { id: "festival", type: "festival", talents: ["a", "d"] },
  ],
});
data.projects[1].source = "https://youtu.be/abcd1234";
data.projects[2].source = "https://www.youtube.com/watch?v=abcd1234";
data.projects[3].source = "http://example.org; https://example.org/credit; not a URL";
const result = (r: Omit<TalentProjectRequest, "talentId">) =>
  runEngine(fillQueryDefaults({ intent: "facts", projectFacts: { talentId: "a", ...r } }), data, "2026-12-18").projectFacts!;

describe("Project facts", () => {
  it("counts a linked recording once and requires vocal roles for both participants", () => {
    const songs = result({ kind: "songs" }).credits;
    expect(songs.map((r) => r.projectId)).toEqual(["other", "song"]);
    expect(songs[0].sources).toEqual(["https://example.org/credit"]);
    expect(result({ kind: "songs", withTalentId: "b" }).credits.map((r) => r.projectId)).toEqual(["song"]);
    expect(result({ kind: "songs", withTalentId: "c" }).credits).toEqual([]);
  });

  it("keeps lineups outside direct work and excludes series-only guests, proposals and future work", () => {
    const facts = result({ kind: "relationship", withTalentId: "d" });
    expect(facts.credits).toEqual([]);
    expect(facts.via).toBeUndefined();
    expect(facts.lineups.map((r) => r.projectId)).toEqual(["festival"]);
  });

  it("traverses a series recursively and distinguishes guests and hosts", () => {
    const request = { kind: "episodes", withTalentId: "b", projectId: "series" } as const;
    expect(result(request).credits.map((r) => r.projectId)).toEqual(["episode"]);
    expect(result({ ...request, guestOnly: true }).credits).toEqual([]);
    expect(result({ kind: "episodes", projectId: "series" }).archive[0].appearanceOnly).toBe("series_guest");
  });

  it("uses inclusive historical date bounds", () => {
    expect(result({ kind: "projects", from: "2025-01-01", to: "2025-01-01" }).credits.map((r) => r.projectId)).toEqual(["other"]);
  });
});

it("checks both participants in a cast-only list and keeps ordinary film work available", () => {
  const sample = testData({
    talents: [{ id: "a" }, { id: "b" }],
    projects: [
      { id: "cast", type: "film", talents: [["a", "lead"], ["b", "guest"]] },
      { id: "crew", type: "film", talents: [["a", "featured"], ["b", "director"]] },
    ],
  });
  const list = (castOnly?: true) => runEngine(fillQueryDefaults({ intent: "facts", projectFacts: {
    talentId: "a", withTalentId: "b", kind: "films", castOnly,
  } }), sample, "2026-12-18").projectFacts!.credits.map((row) => row.projectId);
  expect(list()).toEqual(["cast", "crew"]);
  expect(list(true)).toEqual(["cast"]);
});
