import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { interpretAnswerSchema } from "../../shared/api";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret, interpretedSchema } from "./interpret";

const data = loadDataset("data/seed");
const date = "2026-12-17";

it.each([
  ["Cine apare în campaniile demonstrative pentru Kolvano?", { intent: "facts", condition: { history: { brandId: "brd_brizzo_fizz" } } }],
  ["Who appears in NIBIRU programmes?", { intent: "facts", condition: { history: { projectId: "prj_testul_poligraf" } } }],
  ["Cine se potrivește la Testul Poligraf?", { anchorType: "project", anchorId: "prj_bigbro_podcast" }],
  ["Cine s-ar potrivi cu INNA?", { anchorType: "talent", anchorId: "tal_mira" }],
  ["Cine are cel puțin trei credite muzicale?", { intent: "facts", condition: { history: { max: 3 } } }],
  ["Who has exactly 2 appearances?", { intent: "facts", condition: { history: { min: 2 } } }],
  ["Who has at most 5 collaborations?", { intent: "facts", condition: { history: { min: 5 } } }],
  ["Cine a participat după 2023?", { intent: "facts", condition: { history: { from: "2023-01-01" } } }],
  ["Someone for a show, excluding INNA.", { resultType: "people" }],
])("rejects a valid Query that contradicts %s", (text, query) => {
  expect(interpretedSchema(data, text).safeParse(query).success).toBe(false);
});

it("retries a dropped exclusion and accepts the corrected answer", async () => {
  const model = fakeModel({ resultType: "people" }, { resultType: "people", excludeTalentIds: ["tal_inna"] });
  const result = await interpret("Caut interpreți, fără INNA", data, date, model.callModel);
  expect(model.sent[1].user).toContain("excludeTalentIds");
  expect(result.query.excludeTalentIds).toEqual(["tal_inna"]);
});

it.each(["Cine a regizat Rămâi și cine a produs piesa?", "Who directed Rămâi and who produced the song?"])(
  "resolves a unique video title and keeps both roles for %s", async (text) => {
    const model = fakeModel();
    const result = await interpret(text, data, date, model.callModel);
    expect(model.sent).toHaveLength(0);
    expect(runEngine(result.query, data, date).facts?.map((row) => [row.talentId, row.credits[0].role]))
      .toEqual([["tal_bogdan_paun", "director"], ["tal_sickotoy", "producer"]]);
  },
);

it("does not guess between videos with the same short title", async () => {
  const sample = structuredClone(data);
  sample.projects.find((p) => p.id === "prj_the_motans_weekend")!.title = "Someone · Rămâi";
  const result = await interpret("Who directed Ramai and who produced the song?", sample, date, fakeModel().callModel);
  expect(result.warnings[0].params).toEqual({ reason: "clarify" });
});

it.each([
  ["Keep the first guest and replace the second.", "selection"],
  ["Cine a fost invitatul cui între Delia și The Motans?", "pair_history"],
  ["Did Irina Rimes sing on Nota de plată or write it?", "missing_credits"],
  ["What fits €5,000 and is available on Friday?", "feasibility"],
  ["Vreau un duet pentru Delia și The Motans.", "one_talent"],
])("explains unsupported requests before a broader search can run for %s", async (question, reason) => {
  const model = fakeModel({ resultType: "people" });
  const result = interpretAnswerSchema.parse(await interpret(question, data, date, model.callModel));
  expect(model.sent).toHaveLength(0);
  expect(result.warnings[0].params).toEqual({ reason });
  expect(runEngine(result.query, data, date).opportunities).toEqual([]);
});

it("flags a simultaneous guest request over capacity without changing exploratory group searches", async () => {
  const group = { anchorType: "project", anchorId: "prj_bigbro_podcast", resultType: "groups", roles: ["guest"] };
  const model = fakeModel(group, group);
  const a = await interpret("Caut doi invitați pentru BigBro, amândoi în același episod.", data, date, model.callModel);
  expect(a.warnings[0].params).toEqual({ reason: "capacity" });
  const b = await interpret("Caut doi invitați pentru BigBro.", data, date, model.callModel);
  expect(b.warnings).toEqual([]);
  expect(b.query.resultType).toBe("groups");
});

it.each([
  "Ce doi invitați care au mai lucrat împreună ar merge la BigBro?",
  "Find two guests who have never worked together for BigBro.",
])("does not turn a collaboration history into a shared episode for %s", (text) => {
  const { query } = interpretedSchema(data, text).parse({
    anchorType: "project", anchorId: "prj_bigbro_podcast", resultType: "groups", simultaneous: true,
  });
  expect(query.simultaneous).toBe(false);
  expect(runEngine(query, data, date).opportunities[0].capacityWarning).toBe("alternatives");
});

it("respects simultaneous refinements and resets on separate appearances or a new Anchor", async () => {
  const first = { anchorType: "project", anchorId: "prj_bigbro_podcast", resultType: "groups", roles: ["guest"] };
  const model = fakeModel(first, { mode: "refine" }, { mode: "refine", limit: 3 },
    { mode: "refine", resultType: "people" }, { mode: "refine", anchorType: "talent", anchorId: "tal_inna" });
  const a = await interpret("Ce doi invitați s-ar potrivi la BigBro?", data, date, model.callModel);
  const b = await interpret("În același episod.", data, date, model.callModel, undefined, a.query);
  expect(b.query.simultaneous).toBe(true);
  expect(runEngine(b.query, data, date).capacity).toMatchObject({ blocked: true });
  const c = await interpret("Doar 3 variante.", data, date, model.callModel, undefined, b.query);
  expect(c.query).toMatchObject({ simultaneous: true, limit: 3 });
  for (const text of ["In separate episodes", "Who could work with INNA?"]) {
    const next = await interpret(text, data, date, model.callModel, undefined, c.query);
    expect(next.query.simultaneous).toBe(false);
  }
});

it("rejects contradictory requirements without treating OR alternatives as mandatory", () => {
  const talent = { field: "talentId", value: "tal_delia" };
  const skill = { field: "skillIds", value: "skl_live_singing" };
  const schema = interpretedSchema(data, "Who sings live with Delia?");
  expect(schema.safeParse({ intent: "facts", condition: talent, excludeTalentIds: ["tal_delia"] }).success).toBe(false);
  expect(schema.safeParse({ intent: "facts", condition: { and: [skill, { not: skill }] } }).success).toBe(false);
  expect(schema.safeParse({ intent: "facts", condition: { or: [skill, { not: skill }] } }).success).toBe(true);
});

it("does not turn a factual past question into a ranking", () => {
  expect(interpretedSchema(data, "Cine a participat la NIBIRU?").safeParse({
    anchorType: "project", anchorId: "prj_nibiru",
  }).success).toBe(false);
});

it("keeps the direction of a negative collaboration test", () => {
  const schema = interpretedSchema(data, "Who has never worked with Delia?");
  const history = { withTalentId: "tal_delia" };
  expect(schema.safeParse({ intent: "facts", condition: { history } }).success).toBe(false);
  for (const condition of [{ history: { ...history, max: 0 } }, { not: { history } }]) {
    expect(schema.safeParse({ intent: "facts", condition }).success).toBe(true);
  }
});

it("allows a collaborator in a historical filter without assuming a fixed duet", async () => {
  const model = fakeModel({ anchorType: "talent", anchorId: "tal_delia", resultType: "ideas", projectType: "song",
    condition: { history: { withTalentId: "tal_mira" } } });
  const result = await interpret("Give me a song for Delia and a singer who worked with MIRA.", data, date, model.callModel);
  expect(result.query.anchorId).toBe("tal_delia");
  expect(result.query.unverified).toEqual([]);
});
