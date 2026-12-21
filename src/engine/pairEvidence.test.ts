import { expect, it } from "vitest";
import { loadDataset } from "../server/db/seedFiles";
import { fillQueryDefaults, type ProjectFactRequest } from "../shared/query";
import { runEngine } from "./engine";
import { pairEvidence } from "./pairEvidence";
import { testData } from "./testData";

const catalogue = loadDataset("data/seed");
function check(request: ProjectFactRequest, data = catalogue) {
  const result = runEngine(fillQueryDefaults({ intent: "facts", projectFacts: request }), data, "2026-12-21");
  expect(result.opportunities).toEqual([]);
  const facts = result.projectFacts!;
  return { ...facts, summary: pairEvidence(request, facts) };
}

it.each([
  ["tal_delia", "tal_the_motans"],
  ["tal_the_motans", "tal_delia"],
])("reads the two directions from the roles, starting with %s", (talentId, withTalentId) => {
  const pair = { kind: "songs" as const, talentId, withTalentId };
  const { credits, summary } = check(pair);
  expect(summary).toEqual({ kind: "reciprocal" });
  expect(credits.map(c => [c.projectId, c.startDate, c.participants.find(p => p.role === "featured")?.talentId])).toEqual([
    ["prj_delia_ramai", "2019-04-01", "tal_the_motans"],
    ["prj_the_motans_weekend", "2017-03-11", "tal_delia"],
  ]);
  expect(credits.every(c => c.sources.length)).toBe(true);
  expect(check({ ...pair, to: "2017-12-31" }).summary).toEqual({
    kind: "feature", lead: "tal_the_motans", featured: "tal_delia",
  });
});

it.each([
  ["tal_petre_stefan", "tal_albert_nbn"],
  ["tal_albert_nbn", "tal_petre_stefan"],
])("keeps the counterexamples to a lineup-only claim, starting with %s", (talentId, withTalentId) => {
  const request = { talentId, withTalentId, kind: "relationship" as const };
  const { credits, lineups, summary } = check(request);
  expect(summary).toEqual({ kind: "both" });
  expect(credits.map(c => c.projectId)).toEqual(["prj_petre_stefan_penthouse", "prj_petre_stefan_rockstar"]);
  expect(lineups.map(c => c.projectId)).toEqual([
    "prj_nibiru_beraria_2026_09_01", "prj_nibiru_arena_2026_08_13", "prj_beach_please_2025",
  ]);
  expect(check({ ...request, kind: "songs" }).summary).toEqual({
    kind: "feature", lead: "tal_petre_stefan", featured: "tal_albert_nbn",
  });
  expect(check({ ...request, kind: "projects", from: "2026-01-01" }).summary).toEqual({ kind: "lineupsOnly" });
});

it("never guesses who featured from co-leads, crew, proposed work or incomplete evidence", () => {
  const data = testData({
    talents: ["a", "b", "c"].map(id => ({ id })),
    projects: [
      { id: "co", type: "song", talents: [["a", "lead"], ["b", "lead"]] },
      { id: "audio", type: "music_video", talents: [["a", "producer"], ["b", "featured"]] },
      { id: "future", type: "song", status: "proposed", talents: [["a", "lead"], ["b", "featured"]] },
    ],
  });
  const request = { kind: "songs" as const, talentId: "a", withTalentId: "b" };
  expect(check(request, data).summary).toEqual({ kind: "unclear" });
  expect(check({ ...request, withTalentId: "c" }, data).summary).toEqual({ kind: "unclear" });
  expect(check({ ...request, withTalentId: undefined }, data).summary).toBeNull();
  expect(check({ ...request, kind: "relationship" }, data).summary).toEqual({ kind: "directOnly" });
  expect(check({ ...request, kind: "relationship", withTalentId: "c" }, data).summary).toBeNull();
});

it("keeps indirect links out of the direct count even with shared billing", () => {
  const data = testData({
    talents: ["a", "b", "c"].map(id => ({ id })),
    projects: [
      { id: "one", talents: ["a", "b"] }, { id: "two", talents: ["b", "c"] },
      { id: "show", type: "festival", talents: ["a", "c"] },
    ],
  });
  const result = check({ kind: "relationship", talentId: "a", withTalentId: "c" }, data);
  expect(result.via?.talentId).toBe("b");
  expect(result.summary).toEqual({ kind: "lineupsOnly" });
});
