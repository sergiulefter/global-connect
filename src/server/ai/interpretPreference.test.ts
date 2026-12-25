import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { fillQueryDefaults } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret } from "./interpret";
import { splitPreference } from "./interpretPreference";

const data = loadDataset("data/seed");
const date = "2026-12-22";

it.each([
  ["Recomandă-i INNEI un colaborator, favorizează colaborările directe anterioare.", "Recomandă-i INNEI un colaborator", "tal_inna", "proven"],
  ["Suggest someone for Minelli, favouring a mutual collaborator.", "Suggest someone for Minelli", "tal_minelli", "discovery"],
  ["Caut un partener pentru Smiley, tratează egal legăturile directe și indirecte.", "Caut un partener pentru Smiley", "tal_smiley", "balanced"],
  ["Recomanda-mi pentru MIRA pe cineva printr-un colaborator comun, ca preferinta.", "Recomanda-mi pentru MIRA pe cineva", "tal_mira", "discovery"],
] as const)("sends only the casting request and leaves eligibility open for %s", async (text, brief, anchorId, connectionPreference) => {
  const anchor = { anchorType: "talent", anchorId } as const;
  const model = fakeModel(anchor);
  const { query } = await interpret(text, data, date, model.callModel);
  expect(model.sent.map(m => m.user)).toEqual([brief]);
  expect(query).toEqual(fillQueryDefaults({ ...anchor, connectionPreference }));
  const cards = runEngine(query, data, date).opportunities;
  expect(cards).toHaveLength(10);
  expect(cards.some(c => c.connectionPaths[0]?.distance === 2)).toBe(true);
});

it.each(["worked_before", "never_worked"] as const)("changes preference without relaxing %s", async collaboration => {
  const current = fillQueryDefaults({ anchorType: "talent", anchorId: "tal_delia", collaboration, goal: "new_audience",
    connectionPreference: "balanced", includeExternal: false });
  const model = fakeModel();
  const { query } = await interpret("Prefer proven chemistry instead.", data, date, model.callModel, undefined, current);
  expect(model.sent).toHaveLength(0);
  expect(query).toEqual({ ...current, connectionPreference: "proven" });
  const cards = runEngine(query, data, date).opportunities;
  expect(cards.length).toBeGreaterThan(0);
  for (const card of cards) expect(card.connectionPaths[0]?.distance === 1).toBe(collaboration === "worked_before");
});

it.each([
  ["Favouring a mutual collaborator, suggest someone for Minelli", "suggest someone for Minelli", "discovery"],
  ["Propune un duo favorizând colaborările directe", "Propune un duo", "proven"],
  ["Choose someone for Delia, treat direct and indirect connections equally", "Choose someone for Delia", "balanced"],
  ["For MIRA through a mutual collaborator, as a preference", "For MIRA", "discovery"],
  ["Caut un partener, trateaza egal legaturile directe si indirecte", "Caut un partener", "balanced"],
  ["Find someone INNA has never worked with, favoring a mutual collaborator", "Find someone INNA has never worked with", "discovery"],
  ["Only previous collaborators for Delia, prefer discovery instead", "Only previous collaborators for Delia", "discovery"],
])("preserves the rest of %s", (text, brief, preference) => {
  expect(splitPreference(text)).toEqual({ question: brief, preference });
});

it.each([
  "Find someone for Minelli through a mutual collaborator.",
  "Who fits Delia? Only previous collaborators.",
  "For Delia, do not favor past direct collaborations.",
  "Pentru INNA nu favoriza colaborările anterioare.",
  "Who fits Delia? I don’t prefer new collaborators.",
  "Pentru MIRA, doar printr-un colaborator comun.",
  "Suggest someone for Minelli, prefer a balanced audience.",
  "For Smiley, prefer direct collaborations since 2024.",
])("leaves unmarked, restricted or negated criteria intact for %s", text => {
  expect(splitPreference(text)).toEqual({ question: text });
});

it.each(["Nu vreau colaboratori noi", "Nu prefer colaboratori noi", "I don’t prefer new collaborators"])(
  "requires previous work on initial search and refinement for %s", async clause => {
    const anchor = { resultType: "people", anchorType: "talent", anchorId: "tal_delia" } as const;
    const model = fakeModel({ ...anchor, collaboration: "any" });
    const { query } = await interpret("Who fits Delia? " + clause, data, date, model.callModel);
    expect(query).toEqual(fillQueryDefaults({ ...anchor, collaboration: "worked_before" }));
    const current = fillQueryDefaults({ ...anchor, collaboration: "never_worked", platforms: ["instagram"] });
    const next = await interpret(clause, data, date, model.callModel, undefined, current);
    expect(next.query).toEqual({ ...current, collaboration: "worked_before" });
    expect(model.sent).toHaveLength(1);
  });

it("accepts a hard exclusion against the correct Anchor alongside a soft preference", async () => {
  const request = "Find someone Delia has never worked with, favouring a mutual collaborator.";
  const anchor = { resultType: "people", anchorType: "talent", anchorId: "tal_delia" };
  const model = fakeModel({ ...anchor, collaboration: "never_worked" });
  const result = await interpret(request, data, date, model.callModel);
  expect(result.warnings).toEqual([]);
  expect(result.query).toMatchObject({ ...anchor, collaboration: "never_worked", connectionPreference: "discovery" });
  const cards = runEngine(result.query, data, date).opportunities;
  expect(cards).toHaveLength(10);
  expect(cards.every(c => c.connectionPaths[0]?.distance !== 1)).toBe(true);
});

it("retains a mandatory condition after a preference in the middle of a brief", () => {
  expect(splitPreference("For Delia, favouring a mutual collaborator, only internal singers.")).toEqual({
    preference: "discovery", question: "For Delia, only internal singers",
  });
});

it.each([
  ["Find someone Delia has never worked with.", "tal_inna"],
  ["Who has never worked with Delia?", "tal_delia"],
  ["Find someone Delia has never worked with since 2024.", "tal_delia"],
])("does not accept an unrelated or overly broad ranking exclusion for %s", async (text, anchorId) => {
  const wrong = { resultType: "people", anchorType: "talent", anchorId, collaboration: "never_worked" };
  const model = fakeModel(wrong, wrong);
  const result = await interpret(text, data, date, model.callModel);
  expect(result.warnings[0]?.code).toBe("out_of_scope");
});
