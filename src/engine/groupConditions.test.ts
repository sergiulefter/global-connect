import { expect, it } from "vitest";
import { loadDataset } from "../server/db/seedFiles";
import type { Condition, GroupCondition } from "../shared/condition";
import { engineResultSchema } from "../shared/opportunity";
import { fillQueryDefaults, findUnknownQueryIds, parseQuery, type QueryInput } from "../shared/query";
import { selectCandidates } from "./candidates";
import { countedMembers } from "./groupConditions";
import { combinations } from "./groups";
import { indexData } from "./indexData";
import { buildTarget } from "./target";
import { runEngine } from "./engine";
import { testData } from "./testData";

const today = "2026-12-17";
const data = testData({
  talents: [
    { id: "a", skills: ["skill"], energyLevel: "high", roles: ["guest"] },
    { id: "b", skills: ["skill"], energyLevel: "low", roles: ["host"] },
    { id: "c", energyLevel: null, roles: ["host"] },
    { id: "d", energyLevel: "low", roles: ["guest"] },
  ],
  projects: [
    { id: "show", talents: ["a"] },
    { id: "song1", type: "song", talents: ["a", "b"] },
    { id: "song2", type: "song", talents: ["a"] },
    { id: "plan", type: "song", status: "proposed", talents: ["b"] },
  ],
});
const skill: Condition = { field: "skillIds", value: "skill" };
const rule = (operator: GroupCondition["operator"], count: number, condition: Condition = skill) =>
  ({ operator, count, condition });
const run = (groupConditions: GroupCondition[], input: QueryInput = {}) => engineResultSchema.parse(
  runEngine(fillQueryDefaults({ resultType: "groups", ...input, groupConditions }), data, today),
);
const ids = (r: ReturnType<typeof run>) => r.opportunities.map((o) => o.id).sort();

it("counts members before ranking and preserves the original scores and order", () => {
  const all = run([]).opportunities;
  for (const [operator, count, size] of [
    ["at_least", 1, 5], ["at_most", 1, 5], ["exactly", 1, 4], ["exactly", 0, 1], ["at_least", 2, 1],
  ] as const) {
    const rules = [rule(operator, count)];
    const { opportunities } = run(rules);
    expect(opportunities).toHaveLength(size);
    expect(opportunities.map(({ id, score }) => ({ id, score }))).toEqual(all.filter((o) =>
      opportunities.some((result) => result.id === o.id)).map(({ id, score }) => ({ id, score })));
    expect(run(rules, { limit: 1 }).opportunities).toEqual(opportunities.slice(0, 1));
  }
  expect(ids(run([rule("exactly", 1)], { skillIds: ["skill"] }))).toEqual([]);
  expect(ids(run([rule("exactly", 1)], { roleSlots: ["host", "guest"] }))).toEqual(["a+c", "b+d"]);
});

it("counts the fixed Talent, excludes the Project team and preserves evidence on ideas", () => {
  for (const resultType of ["groups", "ideas"] as const) {
    const answer = run([rule("exactly", 1)], { resultType, anchorType: "talent", anchorId: "a" });
    expect(ids(answer)).toEqual(["a+c", "a+d"]);
    expect(answer.opportunities[0].groupEvidence).toEqual([{ talentIds: ["a"], unknownIds: [] }]);
  }
  expect(ids(run([rule("exactly", 0)], { anchorType: "project", anchorId: "show" }))).toEqual(["c+d"]);
});

it("counts a member once even with many credits and allows overlapping rules", () => {
  const history: Condition = { and: [{ history: { types: ["song"], min: 2 } }, { not: { field: "external", value: "yes" } }] };
  const group = run([rule("exactly", 2), rule("at_least", 1, history)], { groupSize: 3 });
  expect(ids(group)).toEqual(["a+b+c", "a+b+d"]);
  expect(group.opportunities[0].groupEvidence?.map((e) => e.talentIds)).toEqual([["a", "b"], ["a"]]);
});

it("requires a provable count when values are unknown, including zero", () => {
  const high: Condition = { field: "energyLevels", value: "high" };
  const min = run([rule("at_least", 1, high)]);
  expect(min.opportunities.find((g) => g.id === "a+c")?.groupEvidence).toEqual([{ talentIds: ["a"], unknownIds: ["c"] }]);
  expect(ids(run([rule("at_most", 1, high)]))).not.toContain("a+c");
  expect(ids(run([rule("exactly", 0, high)]))).toEqual(["b+d"]);
  const missing = run([rule("at_most", 0, { history: { projectId: "show", types: ["brand_campaign"] } })]);
  expect(missing.warnings).toEqual(["campaign_history_unavailable"]);
  expect(missing.opportunities).toEqual([]);
});

it("validates the scope, integer counts and nested references", () => {
  const groupConditions = [rule("exactly", 1)];
  for (const extra of [{ intent: "facts" }, { resultType: "people" },
    { resultType: "projects", anchorType: "talent", anchorId: "a" }]) {
    expect(parseQuery({ ...extra, groupConditions }).success).toBe(false);
  }
  for (const count of [3, -1, 0.1]) expect(parseQuery({ groupConditions: [rule("at_most", count)] }).success).toBe(false);
  expect(parseQuery({ groupConditions: Array(9).fill(rule("exactly", 1)) }).success).toBe(false);
  const query = fillQueryDefaults({ groupConditions: [rule("exactly", 1, { not: { history: { projectId: "missing" } } })] });
  expect(findUnknownQueryIds(query, data)).toEqual(["projectId: missing"]);
});

it("distinguishes Testul Poligraf guest pairs with at least one improviser from pairs with two", () => {
  const seed = loadDataset("data/seed");
  const input = { resultType: "groups", anchorType: "project", anchorId: "prj_testul_poligraf", roles: ["guest"] } satisfies QueryInput;
  const improv: Condition = { field: "skillIds", value: "skl_improvisation" };
  const pairs = (groupConditions: GroupCondition[]) =>
    runEngine(fillQueryDefaults({ ...input, groupConditions, limit: 10 }), seed, today).opportunities;
  expect(pairs([rule("at_least", 1, improv)])).toHaveLength(10);
  expect(pairs([rule("exactly", 2, improv)])).toHaveLength(3);
  // Count every eligible pair before the top-ten cut.
  const query = fillQueryDefaults(input);
  const index = indexData(seed, today);
  const { ids } = selectCandidates(query, buildTarget(query, index), index, today);
  const all = combinations(ids, 2);
  expect(all).toHaveLength(136);
  for (const [operator, count, size] of [["at_least", 1, 45], ["exactly", 1, 42], ["at_most", 1, 133]] as const) {
    expect(all.filter(countedMembers([rule(operator, count, improv)], index).accepts)).toHaveLength(size);
  }
});
