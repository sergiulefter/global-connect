import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { testData } from "../../engine/testData";
import { interpretAnswerSchema } from "../../shared/api";
import { fillQueryDefaults } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret } from "./interpret";

const data = loadDataset("data/seed");
const today = "2026-12-13";
const brand = { anchorType: "brand", anchorId: "brd_brizzo_fizz" } as const;

it.each(["Cât costă Alex Velea?", "Cine e cel mai popular artist?", "Salut, ce poți să faci?",
  "Fă-mi un plan de campanie pentru Brizzo Fizz.", "How much does INNA charge?", "Write a campaign plan."])(
  "refuses %s even with a current search", async (text) => {
    const model = fakeModel(brand);
    const reply = await interpret(text, data, today, model.callModel, undefined, fillQueryDefaults(brand));
    expect(interpretAnswerSchema.parse(reply).warnings).toEqual([{ code: "out_of_scope", params: {} }]);
    expect(model.sent).toHaveLength(0);
    expect(runEngine(reply.query, data, today).opportunities).toEqual([]);
  },
);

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
    expect(interpretAnswerSchema.parse(answer)).toMatchObject({
      warnings: [{ code: "out_of_scope", params: { reason } }], notApplied: [], nearest: [],
    });
  }
});
