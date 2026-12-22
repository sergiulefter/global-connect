import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { loadDataset } from "../db/seedFiles";
import { interpretedSchema } from "./interpret";

const data = loadDataset("data/seed");
const base = { projectId: "prj_nibiru", scope: "descendants" };
const ask = (text: string, counts: object) => interpretedSchema(data, text).parse({
  intent: "facts", includeExternal: false, condition: { history: { ...base, ...counts } },
}).query;

it.each(["Cine din casă apare într-un singur program NIBIRU?", "Cine are exact o participare la NIBIRU?",
  "Who has exactly one NIBIRU programme appearance?", "Who appeared in only one NIBIRU programme?"])(
  "requires both bounds on %s", text => {
    for (const bound of [{ max: 1 }, { min: 0, max: 1 }, { min: 1 }]) {
      const query = ask(text, bound);
      expect(query.condition).toEqual({ history: { ...base, min: 1, max: 1 } });
      const facts = runEngine(query, data, "2026-12-22").facts!;
      expect(facts).toHaveLength(6);
      expect(facts.every(f => new Set(f.credits.map(c => c.projectId)).size === 1)).toBe(true);
    }
  });

it.each([
  ["Who has at most one NIBIRU programme appearance?", { max: 1 }],
  ["Cine apare în cel mult un singur program NIBIRU?", { max: 1 }],
  ["Cine apare in minimum doua si maximum cinci programe NIBIRU?", { min: 2, max: 5 }],
  ["Who has at least one NIBIRU appearance?", { min: 1 }],
  ["Who appears in four or more NIBIRU programmes?", { min: 4 }],
] as const)("keeps a range or inequality for %s", (text, counts) => {
  expect(ask(text, counts).condition).toEqual({ history: { ...base, ...counts } });
});

it("retries an ambiguous count instead of changing an unrelated condition", () => {
  const conditions = [{ history: { ...base, max: 1 } }, { history: { types: ["film"] } }];
  expect(interpretedSchema(data, "Who appears in exactly one NIBIRU programme and has a film credit?")
    .safeParse({ intent: "facts", condition: { and: conditions } }).success).toBe(false);
});

it("does not mistake a planned single episode for a historical credit", () => {
  const fields = { intent: "rank", resultType: "people", projectType: "episode" };
  expect(interpretedSchema(data, "Recommend someone for a single episode.").parse(fields).query.condition).toBeNull();
});
