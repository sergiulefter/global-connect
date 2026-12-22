import { expect, it } from "vitest";
import { engineResultSchema } from "../shared/opportunity";
import { fillQueryDefaults, querySchema, type PairHistory, type QueryInput } from "../shared/query";
import { runEngine } from "./engine";
import { testData, type TestProject } from "./testData";

const year = { from: "2025-01-01", to: "2025-12-31" };
const performed = { kind: "performance", mode: "worked_before", period: year } as const;
const only = { ...performed, period: { ...year, only: true } } as const;
const noPodcast = { kind: "podcast", mode: "never_worked", period: year } as const;
const song: TestProject = { id: "song", startDate: year.from, talents: [["a", "lead"], ["b", "featured"], ["c", "producer"]] };
const series: TestProject = { id: "show", type: "video_series", genres: ["gen_podcast_interview"] };
const podcast: TestProject = { id: "ep", type: "episode", parentId: "show", startDate: year.to, talents: ["a", "b"] };
const earlier = { ...song, id: "past", startDate: "2024-12-31" };
const later = { ...song, id: "later", startDate: "2026-01-01" };
function run(projects: TestProject[], pairHistory: PairHistory, fields: QueryInput = {}) {
  const data = testData({ talents: ["a", "b", "c"].map((id) => ({ id })), projects });
  const result = runEngine(querySchema.parse(fillQueryDefaults({ ...fields, pairHistory })), data, "2026-12-22");
  return engineResultSchema.parse(result).opportunities;
}

it("selects the newest shared performance in the window, without changing points", () => {
  const projects = [later, earlier, song, { ...song, id: "last", startDate: year.to }];
  const [unbounded] = run(projects, [{ kind: "performance", mode: "worked_before" }]);
  const result = run(projects, [performed]);
  expect(result).toHaveLength(1);
  expect(result[0]).toMatchObject({ id: "a+b", score: unbounded.score, pairEvidence: [{
    period: year, credits: [{ projectId: "last" }],
  }] });
  expect(run([earlier, later], [performed])).toEqual([]);
});

it("checks both roles on the same project even if both people worked that year", () => {
  expect(run([{ ...song, talents: [["a", "lead"]] },
    { ...song, id: "other", talents: [["b", "lead"]] }], [performed])).toEqual([]);
  expect(run([song], [{ ...performed, kind: "production" }]).map(o => o.id).sort()).toEqual(["a+c", "b+c"]);
});

it("rejects older and newer work for only, including a different pair in a trio", () => {
  for (const other of [earlier, later]) {
    expect(run([song, other], [only])).toEqual([]);
    expect(run([song, other], [only], { anchorType: "talent", anchorId: "a" })).toEqual([]);
    const outside: TestProject = { ...other, talents: [["b", "lead"], ["c", "lead"]] };
    for (const fields of [{}, { anchorType: "talent", anchorId: "a" }] as const) {
      expect(run([song, outside], [only], { ...fields, resultType: "groups", groupSize: 3 })).toEqual([]);
    }
  }
  expect(run([song, { ...earlier, status: "proposed" }, { ...later, startDate: "2027-01-01" }], [only]))
    .toMatchObject([{ id: "a+b", pairEvidence: [{ period: only.period }] }]);
});

it("dates a podcast exclusion independently and vetoes any violating duo in a trio", () => {
  const rules: PairHistory = [{ kind: "performance", mode: "worked_before" }, noPodcast];
  expect(run([earlier, series, podcast], rules)).toEqual([]);
  expect(run([earlier, series, { ...podcast, startDate: later.startDate }], rules)[0].pairEvidence![1])
    .toEqual({ kind: "podcast", period: year, credits: [] });
  expect(run([earlier, series, { ...podcast, talents: ["a", "c"] }], rules, { groupSize: 3 })).toEqual([]);
});

it("uses the documented interval up to today for active credits", () => {
  const active = { ...earlier, status: "active" } as const;
  expect(run([active], [performed])).toMatchObject([{ pairEvidence: [{
    credits: [{ startDate: earlier.startDate, throughDate: "2026-12-22" }],
  }] }]);
  expect(run([active], [only])).toEqual([]);
  expect(run([active], [{ ...performed, period: { from: "2026-12-23" } }])).toEqual([]);
  expect(run([active], [{ ...performed, period: { only: true, to: "2026-12-22" } }])).toHaveLength(1);
});

it("rejects invalid pair windows and exclusive periods on negative rules", () => {
  for (const period of [{}, { from: "2025-02-29" }, { from: year.to, to: year.from }, { only: true }] as const) {
    expect(querySchema.safeParse(fillQueryDefaults({ pairHistory: [{ ...performed, period }] })).success).toBe(false);
  }
  expect(querySchema.safeParse(fillQueryDefaults({ pairHistory: [{ ...noPodcast, period: only.period }] })).success).toBe(false);
});
