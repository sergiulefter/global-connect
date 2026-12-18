import { expect, it } from "vitest";
import { engineResultSchema } from "../shared/opportunity";
import { fillQueryDefaults, querySchema, type PairHistory, type QueryInput } from "../shared/query";
import { runEngine } from "./engine";
import { testData, type TestProject } from "./testData";

const today = "2026-12-18";
const performed: PairHistory = [{ kind: "performance", mode: "worked_before" }];
const fresh: PairHistory = [{ kind: "performance", mode: "never_worked" }];
const noPodcast: PairHistory = [{ kind: "podcast", mode: "never_worked" }];
const song: TestProject = { id: "song", talents: [["a", "lead"], ["b", "featured"], ["c", "producer"]] };
const series: TestProject = { id: "show", type: "video_series", genres: ["gen_podcast_interview"] };
const episode: TestProject = { id: "ep", type: "episode", parentId: "show", talents: ["a", "c"] };

function run(projects: TestProject[], input: QueryInput = {}) {
  const data = testData({ talents: ["a", "b", "c"].map((id) => ({ id })), projects });
  const result = runEngine(querySchema.parse(fillQueryDefaults(input)), data, today);
  return engineResultSchema.parse(result).opportunities;
}

it("retains other direct work and the original points for a new performance", () => {
  const base = run([song]);
  const filtered = run([song], { pairHistory: fresh });
  expect(filtered.map((o) => o.id).sort()).toEqual(["a+c", "b+c"]);
  for (const o of filtered) {
    expect(o.score).toBe(base.find((p) => p.id === o.id)!.score);
    expect(o.pairEvidence).toEqual([{ kind: "performance", credits: [] }]);
  }
  expect(run([song], { pairHistory: [...fresh, { kind: "production", mode: "worked_before" }] })).toEqual(
    filtered.map((o) => expect.objectContaining({ id: o.id })));
});

it("checks any pair for each required rule, and every pair for exclusions, including the Anchor", () => {
  const group = { groupSize: 3, anchorType: "talent", anchorId: "b", resultType: "groups" } as const;
  const projects = [song, series, episode];
  expect(run(projects, { ...group, pairHistory: [...performed, ...noPodcast] })).toHaveLength(0);
  const [trio] = run(projects, { ...group, pairHistory: [...performed, { kind: "podcast", mode: "worked_before" }] });
  expect(trio.pairEvidence!.map((rule) => rule.credits[0].projectId)).toEqual(["song", "ep"]);
  expect(trio.pairEvidence![0].credits[0].participants).toEqual([{ talentId: "a", role: "lead" }, { talentId: "b", role: "featured" }]);
  expect(run([song, { ...series, genres: [] }, episode], { ...group, pairHistory: [...performed, ...noPodcast] })).toHaveLength(1);
});

it("requires a performer with a director on a music video and keeps the newest qualifying credit", () => {
  const video: TestProject = { id: "video", type: "music_video", talents: [["a", "director"], ["c", "lead"]] };
  const newer = { ...video, id: "new", status: "active", startDate: today } as const;
  const [o] = run([video, newer, { ...newer, id: "future", startDate: "2027-01-01" }], {
    anchorType: "talent", anchorId: "c", pairHistory: [{ kind: "direction", mode: "worked_before" }],
  });
  expect(o.id).toBe("a");
  expect(o.pairEvidence![0].credits.map((c) => c.projectId)).toEqual(["new"]);
});

it("ignores proposed and future music, festival billing, and unpaired Project candidates", () => {
  const projects: TestProject[] = [{ ...song, status: "proposed" }, { ...song, id: "later", startDate: "2027-01-01" },
    { ...song, id: "fest", type: "festival" }];
  expect(run(projects, { pairHistory: performed })).toHaveLength(0);
  expect(run([{ id: "empty", status: "proposed" }], {
    anchorType: "project", anchorId: "empty", pairHistory: fresh,
  })).toHaveLength(0);
});

it("treats a missing gender as unknown under either polarity", () => {
  const data = testData({ talents: [{ id: "a" }, { id: "b" }, { id: "c" }] });
  data.talents[0].gender = "female";
  data.talents[1].gender = "male";
  const female = { field: "gender", value: "female" } as const;
  for (const condition of [female, { not: female }]) {
    const result = runEngine(fillQueryDefaults({ intent: "facts", condition }), data, today);
    expect(result.facts!.map((t) => t.talentId)).toEqual(["not" in condition ? "b" : "a"]);
  }
  const duos = runEngine(fillQueryDefaults({ positions: [female, { not: female }] }), data, today);
  expect(duos.opportunities.map((o) => o.id)).toEqual(["a+b"]);
});

it("rejects contradictory, empty, unanchored people and factual pair filters", () => {
  for (const input of [{ pairHistory: [...fresh, ...performed] }, { pairHistory: [] },
    { pairHistory: fresh, resultType: "people" }, { intent: "facts", pairHistory: fresh }] satisfies QueryInput[]) {
    expect(querySchema.safeParse(fillQueryDefaults(input)).success).toBe(false);
  }
});
