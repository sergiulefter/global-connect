import { expect, it } from "vitest";
import controls from "../../engine/catalogue.cases.json";
import { runEngine } from "../../engine/engine";
import { loadDataset } from "../db/seedFiles";
import { interpretedSchema } from "./interpret";

const data = loadDataset("data/seed");
const example = controls.find(c => c.number === 92)!;
const history = { projectId: "prj_nibiru", scope: "descendants" };
const zero = { history: { ...history, max: 0 } };

it.each([example.prompt, "Who in GTU is on TikTok and has no recorded NIBIRU programme appearances?",
  "Who in GTU on TikTok has never appeared in NIBIRU programmes?"])("returns people with zero appearances for %s", text => {
  for (const condition of [{ not: zero }, { history }, { not: { history } }, zero]) {
    const { query } = interpretedSchema(data, text).parse({ ...example.query, includeExternal: false, condition });
    expect(query.condition).toEqual(zero);
    expect(query.includeExternal).toBe(true);
    const facts = runEngine(query, data, "2026-12-22").facts!;
    expect(facts.map(f => f.talentId).sort()).toEqual(example.expected);
    expect(facts.every(f => !f.credits.length)).toBe(true);
  }
});

it("limits the correction to the named project and keeps roles, dates and the explicit internal filter", () => {
  const credit = { history: { ...history, roles: ["guest"], from: "2025-01-01", max: 0 } };
  const other = { not: { history: { types: ["film"], max: 0 } } };
  const { query } = interpretedSchema(data, "Who in our group never appeared in NIBIRU programmes as a guest since 2025 but has film credits?")
    .parse({ intent: "facts", includeExternal: false, condition: { and: [other, { not: credit }] } });
  expect(query.includeExternal).toBe(false);
  expect(query.condition).toEqual({ and: [other, credit] });
});

it.each(["Who has appeared in NIBIRU programmes?", "Exclude anyone who never appeared in another show. Who appeared in NIBIRU programmes?"])(
  "does not globally simplify negated zero counts for %s", text => {
    const condition = { not: zero };
    expect(interpretedSchema(data, text).parse({ intent: "facts", condition }).query.condition).toEqual(condition);
  });

it("leaves an explicit exclusion of nonparticipants intact", () => {
  const condition = { not: zero };
  const query = interpretedSchema(data, "Exclude people who have never appeared in NIBIRU programmes.")
    .parse({ intent: "rank", resultType: "people", condition }).query;
  expect(query.condition).toEqual(condition);
});
