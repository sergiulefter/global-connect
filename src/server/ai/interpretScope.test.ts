import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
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
  const answer = await interpret("Who fits a Brizzo Fizz campaign for €5000?", data, today,
    fakeModel({ ...brand, budget: 5000 }).callModel);
  expect(answer.query).toMatchObject({ ...brand, budget: 5000 });
  expect(answer.warnings).toEqual([]);
});
