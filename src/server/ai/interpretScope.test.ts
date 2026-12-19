import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { testData } from "../../engine/testData";
import { interpretAnswerSchema, type ScopeReason } from "../../shared/api";
import { fillQueryDefaults, findUnknownQueryIds } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret } from "./interpret";

const data = loadDataset("data/seed");
const today = "2026-12-13";
const brand = { anchorType: "brand", anchorId: "brd_brizzo_fizz" } as const;

it.each<[string, ScopeReason]>([
  ["Cât costă Alex Velea?", "price"],
  ["Cine e cel mai popular artist?", "popularity"],
  ["Salut, ce poți să faci?", "chat"],
  ["Fă-mi un plan de campanie pentru Brizzo Fizz.", "plan"],
  ["How much does INNA charge?", "price"],
  ["Write a campaign plan.", "plan"],
])("refuses %s with reason %s even with a current search", async (text, reason) => {
  const model = fakeModel(brand);
  const reply = await interpret(text, data, today, model.callModel, undefined, fillQueryDefaults(brand));
  expect(interpretAnswerSchema.parse(reply).warnings).toEqual([{ code: "out_of_scope", params: { reason } }]);
  expect(model.sent).toHaveLength(0);
  expect(runEngine(reply.query, data, today).opportunities).toEqual([]);
});

it("accepts an explicit refusal or an empty answer without ranking anyone", async () => {
  for (const output of [{ outOfScope: true }, { unknownNames: [] }]) {
    const answer = await interpret("Write a press release.", data, today, fakeModel(output).callModel);
    expect(answer.warnings[0]?.code).toBe("out_of_scope");
  }
});

it("keeps casting with a campaign budget", async () => {
  const withBrand = testData({
    talents: [{ id: "tal_a" }],
    brands: [{ id: "brd_brizzo_fizz", categoryId: "cat_soft_drinks" }],
    projects: [{ id: "prj_camp", type: "brand_campaign", brandId: "brd_brizzo_fizz", talents: [["tal_a", "featured"]] }],
  });
  withBrand.brands[0].name = "Brizzo Fizz";
  const answer = await interpret("Who fits a Brizzo Fizz campaign for €5000?", withBrand, today,
    fakeModel({ ...brand, budget: 5000 }).callModel);
  expect(answer.query).toMatchObject({ ...brand, budget: 5000 });
  expect(answer.warnings).toEqual([]);
});

it.each(["În ce proiecte a apărut Antonia?", "Care sunt proiectele la care a participat Micutzu?",
  "Which projects has INNA worked on?", "What has Alex Velea been in?"])(
  "does not substitute collaborators for titles in %s", async (text) => {
    const model = fakeModel({ intent: "facts", condition: { history: { withTalentId: "tal_antonia" } } });
    const reply = await interpret(text, data, today, model.callModel);
    expect(reply.warnings).toEqual([]);
    expect(reply.query).toMatchObject({ intent: "facts", resultType: "projects", projectFacts: { kind: "projects" } });
    expect(model.sent).toHaveLength(0);
  },
);

it("does not substitute one Talent for two, a guessed name or a list of partners for Projects", async () => {
  const subject = { anchorType: "talent", anchorId: "tal_antonia" };
  for (const [text, output] of [
    ["În ce proiect îl putem pune pe Alex Velea?", { ...subject, resultType: "projects" }],
    ["Unde s-ar potrivi Antonia?", subject],
    ["În ce proiect ar merge Antonia și INNA luna viitoare?", { ...subject, resultType: "projects" }],
  ] as const) {
    const reply = await interpret(text, data, today, fakeModel(output).callModel);
    expect(reply.warnings[0]?.code).toBe("out_of_scope");
  }
});

it("distinguishes group size from result count and retains separately requested limits", async () => {
  const model = fakeModel({ groupSize: 3, limit: 3 }, { groupSize: 3, limit: 3 });
  const a = await interpret("Suggest three people for a festival.", data, today, model.callModel);
  const b = await interpret("Suggest three groups of three people.", data, today, model.callModel);
  expect(a.query.limit).toBe(10);
  expect(b.query.limit).toBe(3);
});

it("normalizes a single casting criterion, preserving facts", async () => {
  const condition = { field: "skillIds", value: "skl_live_singing" };
  const model = fakeModel({ condition }, { intent: "facts", condition });
  expect((await interpret("Recommend people who sing live", data, today, model.callModel)).query)
    .toMatchObject({ condition: null, skillIds: [condition.value] });
  expect((await interpret("Who can sing live?", data, today, model.callModel)).query.condition).toEqual(condition);
});

it("leaves an unspecified new format to the Engine and rejects a stale Talent on a new question", async () => {
  const idea = { anchorType: "talent", anchorId: "tal_inna", resultType: "ideas" };
  const model = fakeModel(idea, { ...idea, mode: "new" });
  const reply = await interpret("Ce proiect nou am putea face cu INNA?", data, today, model.callModel);
  expect(reply.query.projectType).toBeNull();
  expect(reply.query.resultType).toBe("ideas");
  const next = await interpret("Ce proiect nou am putea face cu Antonia?", data, today, model.callModel, undefined, reply.query);
  expect(next.warnings[0]?.code).toBe("out_of_scope");
});

it("passes on the reason the model gives for a refusal", async () => {
  const current = fillQueryDefaults({ anchorType: "talent", anchorId: "tal_delia", additionalTalentIds: ["tal_the_motans"], resultType: "ideas" });
  for (const reason of ["selection", "idea_request", "price", "plan", "popularity", "chat", "campaign_brief"] as const) {
    const answer = await interpret("Altceva decât atât", data, today, fakeModel({ outOfScope: reason }).callModel, undefined, current);
    const parsed = interpretAnswerSchema.parse(answer);
    expect(parsed).toMatchObject({
      warnings: [{ code: "out_of_scope", params: { reason } }], notApplied: [],
    });
    expect(parsed.nearest).toHaveLength(reason === "chat" ? 3 : 0);
  }
});

function resultCount(query: ReturnType<typeof fillQueryDefaults>, active = data) {
  expect(findUnknownQueryIds(query, active)).toEqual([]);
  const res = runEngine(query, active, today);
  return res.opportunities.length + (res.facts?.length ?? 0) + (res.projectFacts?.credits.length ?? 0);
}

it("returns reason price and runnable collaborator and song Queries for 'cat costa inna'", async () => {
  const model = fakeModel({});
  const reply = interpretAnswerSchema.parse(await interpret("cat costa inna", data, today, model.callModel));
  expect(model.sent).toHaveLength(0);
  expect(reply.warnings).toEqual([{ code: "out_of_scope", params: { reason: "price" } }]);
  expect(reply.nearest).toEqual([
    fillQueryDefaults({ intent: "facts", condition: { history: { withTalentId: "tal_inna" } } }),
    fillQueryDefaults({ intent: "facts", resultType: "projects", projectFacts: { kind: "songs", talentId: "tal_inna" } }),
  ]);
  for (const q of reply.nearest) expect(resultCount(q)).toBeGreaterThan(0);

  // Omits empty songs Query for a Talent with no songs, and gives no nearest without a named Talent.
  const comedian = interpretAnswerSchema.parse(await interpret("Cât costă George Tănase?", data, today, model.callModel));
  expect(comedian.nearest).toEqual([fillQueryDefaults({ intent: "facts", condition: { history: { withTalentId: "tal_george_tanase" } } })]);
  expect(resultCount(comedian.nearest[0])).toBeGreaterThan(0);
  const generic = interpretAnswerSchema.parse(await interpret("Cât costă un artist?", data, today, model.callModel));
  expect(generic.nearest).toEqual([]);
});

it("returns reason plan with no nearest Queries for 'Fă-mi un plan de campanie.'", async () => {
  const model = fakeModel({});
  const reply = interpretAnswerSchema.parse(await interpret("Fă-mi un plan de campanie.", data, today, model.callModel));
  expect(model.sent).toHaveLength(0);
  expect(reply.warnings).toEqual([{ code: "out_of_scope", params: { reason: "plan" } }]);
  expect(reply.nearest).toEqual([]);
});

it("returns reason campaign_brief for 'Am nevoie de cineva pentru o campanie de vară', but keeps campaign searches with a platform", async () => {
  const question = "Am nevoie de cineva pentru o campanie de vară";
  for (const output of [
    { outOfScope: "campaign_brief" },
    { resultType: "people", projectType: "brand_campaign", notApplied: ["de vară"], unknownNames: [] },
  ]) {
    const reply = interpretAnswerSchema.parse(await interpret(question, data, today, fakeModel(output).callModel));
    expect(reply.warnings).toEqual([{ code: "out_of_scope", params: { reason: "campaign_brief" } }]);
    expect(reply.nearest).toEqual([]);
  }
  const withPlatform = interpretAnswerSchema.parse(await interpret(
    "Am nevoie de cineva pentru o campanie pe TikTok",
    data, today, fakeModel({ resultType: "people", projectType: "brand_campaign", platforms: ["tiktok"], unknownNames: [] }).callModel,
  ));
  expect(withPlatform.warnings).toEqual([]);
  expect(withPlatform.query).toMatchObject({ projectType: "brand_campaign", platforms: ["tiktok"] });
});

it("returns reason chat and three valid demo Queries with results for 'ce poți să faci?'", async () => {
  const model = fakeModel({});
  const reply = interpretAnswerSchema.parse(await interpret("ce poți să faci?", data, today, model.callModel));
  expect(model.sent).toHaveLength(0);
  expect(reply.warnings).toEqual([{ code: "out_of_scope", params: { reason: "chat" } }]);
  expect(reply.nearest).toHaveLength(3);
  for (const q of reply.nearest) expect(resultCount(q)).toBeGreaterThan(0);

  // Never offers Queries whose records are missing from Active Data.
  const tiny = testData({ talents: [{ id: "tal_only" }] });
  const empty = interpretAnswerSchema.parse(await interpret("ce poți să faci?", tiny, today, model.callModel));
  expect(empty.warnings).toEqual([{ code: "out_of_scope", params: { reason: "chat" } }]);
  expect(empty.nearest).toEqual([]);
});
