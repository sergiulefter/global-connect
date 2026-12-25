import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { realitySkill } from "../../shared/condition";
import { fillQueryDefaults } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { sameFactFilters } from "./evaluationFilters";
import { fakeModel } from "./fakeModel";
import { interpret, interpretedSchema } from "./interpret";

const data = loadDataset("data/seed");
const date = "2026-12-24";
const question = "Cine a fost într-un concurs reality de aventură și într-o serie video?";
const race = { field: "skillIds", value: realitySkill } as const;
const series = { history: { types: ["video_series" as const] } };
const and = [race, series];

it.each([question, "Who appeared on an adventure reality show and in a video series?"])(
  "normalizes list Skills and requires separate proof by default for %s", text => {
    const schema = interpretedSchema(data, text);
    const { query } = schema.parse({ intent: "facts", skillIds: [realitySkill], condition: series });
    expect(query.condition).toEqual({ and: [series, race] });
    expect(query.skillIds).toEqual([]);
    expect(runEngine(query, data, date).facts).toHaveLength(13);
    expect(schema.parse({ intent: "facts", condition: { and, sameProject: true } }).query.condition).toEqual({ and });
    for (const condition of [series, race, { or: and }, { and: [race, { history: { types: ["episode"] } }] }]) {
      expect(schema.safeParse({ intent: "facts", condition }).success).toBe(false);
    }
  });

it("keeps the same-Project override on a follow-up and restores separate evidence on request", async () => {
  const model = fakeModel();
  const original = fillQueryDefaults({ intent: "facts", condition: { and }, includeExternal: false });
  const result = await interpret("Dar în același proiect?", data, date, model.callModel, undefined, original);
  expect(result.query).toEqual({ ...original, condition: { and, sameProject: true } });
  expect(sameFactFilters(result.query, original)).toBe(false);
  const back = await interpret("In different projects?", data, date, model.callModel, undefined, result.query);
  expect(back.query).toEqual(original);
  expect(model.sent).toHaveLength(0);
});

it("respects an explicit same-Project request even when the flag was omitted", () => {
  const { query } = interpretedSchema(data, question.replace("?", " în același proiect?"))
    .parse({ intent: "facts", condition: { and } });
  expect(query.condition).toEqual({ and, sameProject: true });
  expect(runEngine(query, data, date).facts).toHaveLength(18);
});

it.each(["Who appeared in an episode?", "Cine a participat într-un episod?"])(
  "rejects a series roster for %s", text => {
    expect(interpretedSchema(data, text).safeParse({ intent: "facts", condition: series }).success).toBe(false);
  });
