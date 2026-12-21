import { describe, expect, it } from "vitest";
import { loadDataset } from "../server/db/seedFiles";
import { answerSchema } from "../shared/api";
import { answerQuery, readQuery } from "../app/api/opportunities/answer";
import type { Condition } from "../shared/condition";
import { fillQueryDefaults } from "../shared/query";
import baseline from "./baseline.cases.json";
import cases from "./catalogue.cases.json";
import { runEngine } from "./engine";
import { indexData } from "./indexData";
import { testData } from "./testData";

const data = loadDataset("data/seed");
const today = "2026-12-13";
const index = indexData(data, today);

describe("Cumulative Dataset — manual Queries from the 100 independent controls", () => {
  it.each(cases)("$prompt", ({ query, expected }) => {
    const input = readQuery({ query });
    if (!input.ok) throw new Error(input.message);
    const response = answerQuery(input.value, { data, dataVersion: 2 }, today);
    if (!response.ok) throw new Error(response.message);
    const answer = answerSchema.parse(response.value);
    expect(answer.opportunities).toEqual([]);
    expect(answer.facts?.map((row) => row.talentId).sort()).toEqual([...expected].sort());
  });
});

it("retains NIBIRU credits, without creating strong links between the 95 programme-only pairs", () => {
  const programmes = index.history.descendants("prj_nibiru");
  expect(programmes.size).toBe(79);
  const ids = [...new Set([...programmes].flatMap((key) => [...index.talentsOn(key)]))];
  expect(ids.length).toBe(44);
  let count = 0;
  for (const a of ids) for (const b of ids) {
    if (a >= b) continue;
    const shared = [...index.projectsOf(a)].filter((id) => index.projectsOf(b).has(id));
    if (shared.length && shared.every((id) => programmes.has(id))) {
      expect(index.sharedProjects(a, b)).toEqual([]);
      count++;
    }
  }
  expect(count).toBe(95);
});

const guest = fillQueryDefaults({ anchorType: "project", anchorId: "prj_a_fost_o_gluma",
  roles: ["guest"], periodStart: "2027-01-01", periodEnd: "2027-01-31" });
it("preserves the cumulative Dataset baseline order before the interface limit", () => {
  const { opportunities } = runEngine({ ...guest, limit: data.talents.length, profile: "baseline" }, data, today);
  expect(opportunities.map((o) => [o.members[0].name, o.score])).toEqual(baseline);
});
it("automatically selects Entertainment for the January demo and respects availability", () => {
  const { opportunities } = runEngine(guest, data, today);
  expect(opportunities.slice(0, 5).map((o) => [o.id, o.score])).toEqual([
    ["tal_dracea", 71], ["tal_bromania", 69], ["tal_madalin_cirje", 69],
    ["tal_codin_maticiuc", 69], ["tal_george_tanase", 67],
  ]);
  const unavailable = {
    id: "una_dracea_test", talentId: "tal_dracea", startDate: "2027-01-01", endDate: "2027-02-28",
    reason: null, source: "test", updatedAt: "2026-12-13T00:00:00Z",
  };
  const after = runEngine({ ...guest, includeExternal: false }, { ...data, unavailability: [...data.unavailability, unavailable] }, today);
  expect(after.opportunities[0].id).toBe("tal_bromania");
  expect(after.hidden.unavailable).toBe(1);
});

it("pauses even a manually negated campaign test when the Project lacks commercial history", () => {
  const result = runEngine(fillQueryDefaults({ intent: "facts", condition: {
    not: { history: { projectId: "prj_nibiru", types: ["brand_campaign"] } },
  } }), data, today);
  expect(result.warnings).toEqual(["campaign_history_unavailable"]);
  expect(result.facts).toBeUndefined();
});

it("shows which live skill satisfies a trap OR condition, without duplicating Talents", () => {
  const skillIds = ["skl_live_rap", "skl_live_singing"];
  const query = fillQueryDefaults({
    intent: "facts", genreIds: ["gen_trap"],
    condition: { or: skillIds.map((value) => ({ field: "skillIds", value })) },
  });
  const result = runEngine(query, data, today);
  const expected = new Set([...cases[82].expected, ...cases[83].expected]);
  expect(result.facts?.map((row) => row.talentId)).toEqual([...expected].sort());
  for (const row of result.facts!) {
    expect(row.skillIds).toEqual(skillIds.filter((id) => index.skillsOf(row.talentId).has(id)));
  }
});

it("retains all programme credits through negation and excludes evidence from failed alternatives", () => {
  const history = { projectId: "prj_nibiru", scope: "descendants" } as const;
  const facts = (condition: Condition) => runEngine(fillQueryDefaults({ intent: "facts", condition }), data, today).facts!;
  const expected = facts({ history });
  expect(expected).toHaveLength(44);
  expect(expected.flatMap((f) => f.credits)).toHaveLength(161);
  expect(facts({ not: { not: { history } } })).toEqual(expected);
  expect(facts({ not: { history: { ...history, max: 0 } } })).toEqual(expected);
  expect(facts({ or: [{ and: [
    { field: "skillIds", value: "skl_live_singing" },
    { history: { types: ["song"] } },
    { field: "talentId", value: "tal_dracea" },
  ] }, { history }] })).toEqual(expected);
  expect(facts({ not: { or: [{ not: { history } }, { history: { ...history, min: 999 } }] } })).toEqual(expected);
});

it("does not use a different year, status or Brand as evidence of campaign coverage", () => {
  const sample = testData({
    talents: [{ id: "tal_a" }],
    brands: [{ id: "brd_kolvano" }, { id: "brd_other" }],
    projects: [
      { id: "prj_nibiru", type: "live_show", status: "active", startDate: "2025-07-29", talents: [["tal_a", "producer"]] },
      { id: "prj_camp_kolvano", type: "brand_campaign", status: "finished", parentId: "prj_nibiru", brandId: "brd_kolvano", startDate: "2025-09-01", talents: [["tal_a", "featured"]] },
    ],
  });
  const campaign = sample.projects.find((p) => p.id === "prj_camp_kolvano")!;
  campaign.endDate = "2025-10-01";
  const history = { projectId: "prj_nibiru", types: [campaign.type], max: 0 };
  const search = (condition: Condition) => runEngine(fillQueryDefaults({ intent: "facts", condition }), sample, today);
  for (const condition of [
    { history: { ...history, from: "2026-01-01" } },
    { not: { history: { ...history, to: "2025-08-31" } } },
    { history: { ...history, brandId: "brd_other" } },
    { history: { ...history, status: "active" as const } },
  ]) {
    const result = search(condition);
    expect(result.warnings).toEqual(["campaign_history_unavailable"]);
    expect(result.facts).toBeUndefined();
  }
  expect(search({ history: { ...history, from: campaign.endDate } }).warnings).toEqual([]);
});

it("pauses campaign filters without a Project when the catalogue has no campaigns", () => {
  const absent: Condition = { history: { types: ["brand_campaign"], max: 0 } };
  const credit: Condition = { history: { types: ["brand_campaign"] } };
  for (const condition of [absent, credit, { not: credit }]) {
    const result = runEngine(fillQueryDefaults({ intent: "facts", condition }), data, today);
    expect(result.warnings).toEqual(["campaign_history_unavailable"]);
    expect(result.facts).toBeUndefined();
  }
  const group = runEngine(fillQueryDefaults({ resultType: "groups", positions: [absent] }), data, today);
  expect(group.warnings).toEqual(["campaign_history_unavailable"]);
  expect(group.opportunities).toEqual([]);
});
