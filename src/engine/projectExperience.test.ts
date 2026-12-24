import { expect, it } from "vitest";
import { loadDataset } from "../server/db/seedFiles";
import compilations from "../shared/compilations.json";
import { conditionSchema, realitySkill, type Condition } from "../shared/condition";
import { fillQueryDefaults } from "../shared/query";
import { runEngine } from "./engine";
import { testData } from "./testData";

const date = "2026-12-24";
const series: Condition = { history: { types: ["video_series"] } };
const episode: Condition = { history: { types: ["episode"] } };
const race: Condition = { field: "skillIds", value: realitySkill };
const data = testData({
  talents: ["roster", "guest", "both", "montage", "solo"].map(id => ({ id })),
  projects: [
    { id: "show", type: "video_series", talents: ["roster", ["both", "host"]] },
    { id: "season", type: "video_series", parentId: "show" },
    { id: "first", type: "episode", startDate: "2025-01-02", parentId: "season", talents: ["guest", "both"] },
    { id: "second", type: "episode", parentId: "season", talents: ["guest"] },
    { id: "other", type: "video_series", talents: ["both"] },
    { id: "best", type: "episode", parentId: "season", talents: ["montage"] },
    { id: "event", type: "festival" },
    { id: "orphan", type: "episode", parentId: "event", talents: ["solo"] },
  ],
});
data.projects.find(p => p.id === "best")!.source = compilations[0];
function facts(condition: Condition, store = data, skillIds: string[] = []) {
  return runEngine(fillQueryDefaults({ intent: "facts", condition, skillIds }), store, date).facts!;
}
const ids = (condition: Condition) => facts(condition).map(f => f.talentId).sort();

it("counts a show once, keeps actual episode evidence and excludes compilations", () => {
  expect(ids(series)).toEqual(["both", "guest", "roster"]);
  expect(ids(episode)).toEqual(["both", "guest", "solo"]);
  expect(ids({ history: { types: ["video_series"], min: 2 } })).toEqual(["both"]);
  expect(ids({ history: { types: ["video_series"], max: 0 } })).toEqual(["montage", "solo"]);
  expect(ids({ history: { types: ["episode"], min: 2 } })).toEqual(["guest"]);
  const filtered = facts({ history: { types: ["video_series"], roles: ["guest"], from: "2025-01-02", to: "2025-01-02" } });
  expect(filtered.find(f => f.talentId === "guest")?.credits).toMatchObject([{ projectId: "first", type: "episode", role: "guest" }]);
  expect(ids({ history: { projectId: "show", scope: "self", types: ["video_series"] } })).toEqual(["both", "roster"]);
});

it("requires independent evidence, even through nested AND, alternatives and negation", () => {
  const two = { and: [series, episode] };
  expect(ids(two)).toEqual(["both"]);
  expect(ids({ and: [episode, { and: [series] }] })).toEqual(["both"]);
  expect(ids({ and: [{ or: [series, { history: { types: ["film"] } }] }, episode] })).toEqual(["both"]);
  expect(ids({ not: two })).toEqual(["guest", "montage", "roster", "solo"]);
  expect(ids({ and: [series, { not: episode }] })).toEqual(["roster"]);
  expect(ids({ and: [series, { history: { types: ["episode"], max: 0 } }] })).toEqual(["roster"]);
  expect(ids({ and: [series, episode, { history: { projectId: "other" } }] })).toEqual([]);
});

it("limits same-Project proof to the shared credit and rejects invalid flags", () => {
  const same = conditionSchema.parse({ and: [series, episode], sameProject: true });
  expect(ids(same)).toEqual(["both", "guest"]);
  expect(facts(same).find(f => f.talentId === "both")?.credits).toMatchObject([{ projectId: "first" }]);
  expect(conditionSchema.safeParse({ or: [series, episode], sameProject: true }).success).toBe(false);
  expect(conditionSchema.safeParse({ and: [series, episode], sameProject: "yes" }).success).toBe(false);
});

it("checks actual evidence for case 76, including the seven episode-only second credits", () => {
  const store = loadDataset("data/seed");
  const results = facts({ and: [race, series] }, store);
  expect(results.map(f => f.talentId).sort()).toEqual([
    "tal_adrian_elicopter", "tal_alex_velea", "tal_alexia_eram", "tal_catalin_bordea", "tal_george_tanase",
    "tal_ionut_rusu", "tal_iorga", "tal_laura_giurcanu", "tal_mario_fresh",
    "tal_nelu_cortea", "tal_puya", "tal_sanziana_negru", "tal_speak",
  ]);
  expect(facts(series, store, [realitySkill])).toEqual(results);
  expect(results.filter(f => f.credits.filter(c => c.type === "video_series").length === 1)).toHaveLength(7);
  for (const f of results) {
    expect(f.credits.length).toBeGreaterThanOrEqual(2);
    expect(f.credits.some(c => c.role === "lead" && c.type === "video_series")).toBe(true);
  }
  const same = facts({ and: [race, series], sameProject: true }, store);
  expect(same).toHaveLength(18);
  expect(same.every(f => f.credits.length === 1)).toBe(true);
});

it("can reassign the broad credit to leave a specific one free, without reusing a Project for a third kind", () => {
  const store = testData({
    talents: [{ id: "host" }],
    projects: [
      { id: "a", type: "film", talents: [["host", "lead"]] },
      { id: "b", type: "film", talents: [["host", "guest"]] },
    ],
  });
  const film: Condition = { history: { types: ["film"] } };
  const lead: Condition = { history: { roles: ["lead"] } };
  expect(facts({ and: [film, lead] }, store)).toEqual(facts({ and: [lead, film] }, store));
  expect(facts({ and: [film, lead] }, store)).toHaveLength(1);
  expect(facts({ and: [film, lead, { history: { projectId: "b" } }] }, store)).toEqual([]);
  expect(facts({ and: [lead, { history: { types: ["film"], min: 2 } }] }, store)).toEqual([]);
  expect(facts({ and: [film, lead], sameProject: true }, store)[0].credits).toMatchObject([{ projectId: "a" }]);
});

it("keeps an unknown collaborator unknown even under NOT and preserves episode count units", () => {
  const condition: Condition = { and: [series, { history: { withTalentId: "both" } }] };
  expect(ids({ not: condition })).not.toContain("both");
  const store = structuredClone(data);
  store.projectTalents.push({ talentId: "both", projectId: "second", role: "guest" });
  expect(facts({ and: [series, { history: { types: ["episode"], min: 2 } }] }, store)
    .map(f => f.talentId)).toEqual(["both"]);
});
