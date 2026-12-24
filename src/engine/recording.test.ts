import { expect, it } from "vitest";
import { loadDataset } from "../server/db/seedFiles";
import { projectFactsSchema } from "../shared/opportunity";
import { fillQueryDefaults, findUnknownQueryIds, parseQuery } from "../shared/query";
import { runEngine } from "./engine";
import reviews from "./writingCredits.json";

const data = loadDataset("data/seed");
const date = "2026-12-24";
const projectId = "prj_the_motans_nota_de_plata";
const query = fillQueryDefaults({ intent: "facts", projectFacts: { kind: "recording", projectId, talentId: "tal_irina_rimes" } });

it("reports reviewed writing independently of performers, without adding a collaboration", () => {
  const result = runEngine(query, data, date);
  expect(result.opportunities).toEqual([]);
  expect(result.projectFacts?.recording).toEqual({
    projectId, startDate: "2017-09-26", performers: ["tal_the_motans", "tal_inna"],
    music: ["Irina Rimes"], lyrics: ["Irina Rimes"], writing: [], sources: ["https://www.youtube.com/watch?v=BCA-O0eJQzE"],
  });
  expect(runEngine(query, data, date)).toEqual(result);
  const vocal = fillQueryDefaults({ intent: "facts", projectFacts: { kind: "songs", projectId, talentId: "tal_irina_rimes" } });
  expect(runEngine(vocal, data, date).projectFacts?.credits).toEqual([]);
});

it("checks every attribution against the reviewed source and the actual names in its description", () => {
  expect(new Set(reviews.map(r => r.source)).size).toBe(reviews.length);
  for (const review of reviews) {
    const project = data.projects.find(p => p.source.split(";").map(s => s.trim()).includes(review.source));
    expect(project?.description).toBe(review.description);
    for (const name of [...review.music ?? [], ...review.lyrics ?? [], ...review.writing ?? []]) {
      expect(review.description).toContain(name);
    }
    const request = fillQueryDefaults({ intent: "facts", projectFacts: { kind: "recording", projectId: project!.id } });
    const row = projectFactsSchema.parse(runEngine(request, data, date).projectFacts).recording;
    expect(row).toMatchObject({ music: review.music ?? [], lyrics: review.lyrics ?? [], writing: review.writing ?? [] });
  }
});

it.each([{ description: null }, { description: "Irina Rimes nu este creditată." }, { source: "https://example.com/other" }])(
  "retains only the documented performance after a change to %o", patch => {
    const changed = structuredClone(data);
    Object.assign(changed.projects.find(p => p.id === projectId)!, patch);
    expect(runEngine(query, changed, date).projectFacts?.recording).toMatchObject({
      performers: ["tal_the_motans", "tal_inna"], lyrics: [], music: [], writing: [],
    });
  });

it.each([{ type: "episode" }, { status: "proposed" }, { startDate: "2027-01-01" }])("omits a recording for %o", patch => {
  const changed = structuredClone(data);
  Object.assign(changed.projects.find(p => p.id === projectId)!, patch);
  expect(runEngine(query, changed, date).projectFacts?.recording).toBeUndefined();
});

it("requires a real Project, allows one optional Talent and rejects unsupported filters", () => {
  const request = { kind: "recording" as const, projectId };
  expect(parseQuery({ intent: "facts", projectFacts: request }).success).toBe(true);
  for (const patch of [{ projectId: undefined }, { withTalentId: "tal_inna" }, { from: date }, { guestOnly: true }]) {
    expect(parseQuery({ intent: "facts", projectFacts: { ...request, ...patch } }).success).toBe(false);
  }
  expect(findUnknownQueryIds({ ...query, projectFacts: { ...request, projectId: "prj_other", talentId: "tal_other" } }, data)).toHaveLength(2);
});
