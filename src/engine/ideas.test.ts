import { expect, it } from "vitest";
import { engineResultSchema } from "../shared/opportunity";
import { fillQueryDefaults, parseQuery } from "../shared/query";
import { runEngine } from "./engine";
import { automaticIdea, ideaType } from "./ideas";
import { indexData } from "./indexData";
import { testData, type TestProject } from "./testData";

const today = "2026-12-13";
const fixed = { resultType: "ideas", anchorType: "talent", anchorId: "tal_x" } as const;
const talents = [{ id: "tal_x" }, { id: "tal_y" }, { id: "tal_z" }];
const data = testData({ talents, projects: [
  { id: "prj_a", type: "song", talents: ["tal_x"] },
  { id: "prj_b", type: "film", talents: ["tal_x"], startDate: "2025-01-01" },
  { id: "prj_c", type: "song", talents: ["tal_x"], status: "proposed" },
  { id: "prj_d", type: "song", talents: ["tal_x"], status: "active", startDate: "2027-01-01" },
] });

it("uses the most recent tied format, ignoring future and proposed Projects", () => {
  const idx = indexData(data, today);
  expect(ideaType("tal_x", idx)).toBe("film");
  expect(ideaType("tal_y", idx)).toBe("video_series");
  expect(parseQuery({ resultType: "ideas" }).success).toBe(false);
  expect(parseQuery({ ...fixed, intent: "facts" }).success).toBe(false);
});

const credit = (id: string, type: TestProject["type"], startDate: string, parentId?: string): TestProject =>
  ({ id, type, startDate, parentId, talents: [["tal_x", "lead"]] });
const resolve = (projects: TestProject[]) => automaticIdea("tal_x", indexData(testData({ talents, projects }), today));

it("prioritizes direct work even over several recent lineups and counts nested programmes once", () => {
  const events = [
    credit("root", "festival", "2024-01-01"),
    credit("stage", "live_show", "2025-01-01", "root"),
    credit("slot", "live_show", "2026-01-01", "stage"),
    { id: "another", type: "festival" as const },
    credit("other", "live_show", "2025-01-01", "another"),
  ];
  const fallback = resolve(events);
  expect(fallback.type).toBe("live_show");
  expect(fallback.formats).toEqual([{ type: "live_show", lineup: true, count: 2, projectId: "slot", role: "lead", startDate: "2026-01-01" }]);
  const music = credit("single", "song", "2023-01-01");
  const mixed = resolve([...events, music]);
  expect(mixed.type).toBe("song");
  expect(mixed.formats[1]).toEqual(fallback.formats[0]);
  const live = credit("live", "live_show", "2023-02-01");
  expect(resolve([...events, music, live]).formats).toMatchObject([
    { type: "live_show", projectId: "live", count: 1, lineup: false }, { type: "song" },
  ]);
});

it("keeps independent festival lineups separate under an unrelated parent", () => {
  const idea = resolve([
    { id: "archive", type: "video_series" },
    credit("first", "festival", "2024-01-01", "archive"),
    credit("second", "festival", "2025-01-01", "archive"),
  ]);
  expect(idea.formats).toMatchObject([{ type: "festival", lineup: true, count: 2, projectId: "second" }]);
});

it("counts the series once, keeps the latest credited episode and breaks ties independently of row order", () => {
  const projects = [
    credit("series", "video_series", "2021-01-01"),
    credit("season", "video_series", "2022-01-01", "series"),
    credit("b", "episode", "2025-01-01", "season"),
    credit("a", "episode", "2025-01-01", "season"),
    credit("clip", "music_video", "2025-01-01"),
    credit("song", "song", "2024-01-01"),
  ];
  const idea = resolve(projects);
  expect(idea.formats).toMatchObject([
    { type: "music_video", count: 1, projectId: "clip" },
    { type: "video_series", count: 1, projectId: "a" },
  ]);
  expect(resolve([...projects].reverse())).toEqual(idea);
  expect(resolve([...projects, credit("second", "video_series", "2020-01-01")]).formats[0])
    .toMatchObject({ type: "video_series", count: 2, projectId: "a" });
});

it("keeps fictional campaigns out of automatic evidence and honors explicit campaign and live formats", () => {
  const source = testData({ talents, brands: [{ id: "brand" }], projects: [
    { ...credit("demo", "brand_campaign", "2025-02-01"), brandId: "brand" },
    { ...credit("planned", "film", "2025-03-01"), status: "proposed" },
    credit("future", "song", "2027-01-01"),
  ] });
  const result = runEngine(fillQueryDefaults(fixed), source, today);
  expect(result.ideaFormats).toEqual([]);
  expect(result.opportunities[0].ideaType).toBe("video_series");
  for (const projectType of ["brand_campaign", "live_show", "festival"] as const) {
    const explicit = runEngine(fillQueryDefaults({ ...fixed, projectType }), source, today);
    expect(explicit.ideaFormats).toBeUndefined();
    expect(explicit.opportunities[0].ideaType).toBe(projectType);
  }
});

it("ranks the same groups with the resolved type, never changing Active Data", () => {
  const before = structuredClone(data);
  for (const projectType of [null, "music_video"] as const) {
    const query = fillQueryDefaults({ ...fixed, projectType });
    const answer = engineResultSchema.parse(runEngine(query, data, today));
    const type = projectType ?? "film";
    const groups = runEngine({ ...query, resultType: "groups", projectType: type }, data, today);
    expect(answer.opportunities).toEqual(groups.opportunities.map((o) => ({ ...o, ideaType: type })));
    expect(answer.opportunities).toHaveLength(2);
    expect(answer.opportunities.every((o) => o.members.some((m) => m.id === "tal_x"))).toBe(true);
  }
  expect(data).toEqual(before);
});

it("keeps slot and group constraints on a new concept", () => {
  const query = fillQueryDefaults({ ...fixed, groupSize: 3, roleSlots: ["host"] });
  expect(runEngine(query, data, today).opportunities).toHaveLength(0);
  expect(runEngine({ ...query, roleSlots: [] }, data, today).opportunities[0].members).toHaveLength(3);
});

const trio = { ...fixed, additionalTalentIds: ["tal_y", "tal_z"] };

it("gives a fixed trio one symmetric score and chooses by coverage before volume", () => {
  const dataset = testData({ talents: [...talents, { id: "tal_other" }], projects: [
    ...Array.from({ length: 10 }, (_, i) => credit("song" + i, "song", "2026-01-01")),
    { id: "show", type: "video_series", talents: ["tal_y", "tal_z"] },
  ] });
  const result = runEngine(fillQueryDefaults(trio), dataset, today);
  expect(engineResultSchema.parse(result)).toEqual(result);
  expect(result.opportunities).toHaveLength(1);
  expect(result.opportunities[0]).toMatchObject({ id: "tal_x+tal_y+tal_z", ideaType: "video_series" });
  expect(result.ideaFormats).toMatchObject([
    { count: 2, supporters: [{ talentId: "tal_y" }, { talentId: "tal_z" }] },
    { count: 1, type: "song", supporters: [{ talentId: "tal_x", count: 10 }] },
  ]);
  const reversed = { ...fixed, anchorId: "tal_z", additionalTalentIds: ["tal_y", "tal_x"] };
  expect(runEngine(fillQueryDefaults(reversed), dataset, today)).toEqual(result);
  const manual = runEngine(fillQueryDefaults({ ...trio, projectType: "live_show" }), dataset, today);
  expect(manual.ideaFormats).toBeUndefined();
  expect(manual.opportunities[0].ideaType).toBe("live_show");
});

it("applies every filter, period and restriction to the exact group without substitution", () => {
  const pair = { ...fixed, additionalTalentIds: ["tal_y"] };
  const dataset = testData({ talents: [{ id: "tal_x", isExternal: true }, { id: "tal_y", unavailable: [[today, today]] }, { id: "tal_z" }] });
  expect(runEngine(fillQueryDefaults(pair), dataset, today).opportunities[0].id).toBe("tal_x+tal_y");
  expect(runEngine(fillQueryDefaults({ ...pair, includeExternal: false }), dataset, today).opportunities).toEqual([]);
  const period = runEngine(fillQueryDefaults({ ...pair, periodStart: today, periodEnd: today }), dataset, today);
  expect(period.warnings).toEqual(["anchor_unavailable"]);
  expect(period.opportunities).toEqual([]);
  const restricted = testData({ talents, restrictions: [["tal_x", "tal_y"]] });
  expect(runEngine(fillQueryDefaults(pair), restricted, today).opportunities).toEqual([]);
  expect(runEngine(fillQueryDefaults({ ...pair, collaboration: "worked_before" }), dataset, today).opportunities).toEqual([]);
});

it("rejects contradictory fixed groups and keeps the non-musical fallback", () => {
  for (const patch of [{ additionalTalentIds: ["tal_x"] }, { groupSize: 2 }, { excludeTalentIds: ["tal_z"] },
    { roleSlots: ["lead"] }, { positions: [{ field: "talentId", value: "tal_y" }] },
    { groupConditions: [{ count: 0, operator: "exactly", condition: { field: "external", value: "yes" } }] },
    { nonMusic: true, projectType: "song" }]) expect(parseQuery({ ...trio, ...patch }).success).toBe(false);
  const fallback = testData({ talents, projects: [credit("music", "song", "2025-01-01")] });
  const result = runEngine(fillQueryDefaults({ ...trio, nonMusic: true }), fallback, today);
  expect(result.ideaFormats).toEqual([]);
  expect(result.opportunities[0].ideaType).toBe("video_series");
});
