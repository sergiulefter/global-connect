import { expect, it } from "vitest";
import { fillQueryDefaults } from "../../shared/query";
import { data, TODAY } from "./pitchCards";
import { fakeModel } from "./fakeModel";
import { interpret } from "./interpret";
import { talentMentions, talentNames } from "./interpretNames";

const current = fillQueryDefaults({ anchorType: "talent", anchorId: "tal_delia", resultType: "groups",
  excludeTalentIds: ["tal_inna"], pairHistory: [{ kind: "performance", mode: "never_worked" }],
  groupConditions: [{ count: 1, operator: "at_least", condition: { field: "skillIds", value: "skl_live_singing" } }],
});
it.each(["Fără externi, SICKOTOY și Connect R", "Among them, exclude externals, Alex Cotoi and ConnectR"])(
  "preserves the full search for %s", async (text) => {
    const changes = { includeExternal: false, excludeTalentIds: ["tal_inna", "tal_sickotoy", "tal_connect_r"] };
    const answer = await interpret(text, data, TODAY, fakeModel({ mode: "refine", ...changes }).callModel, undefined, current);
    expect(answer.query).toEqual({ ...current, ...changes });
  });
it("resolves aliases in relationship searches and asks for clarification on a collision", async () => {
  const text = "Who connects SICKOTOY and INNA?";
  const ask = (snapshot: typeof data) => interpret(text, snapshot, TODAY, fakeModel({ projectFacts: { talentId: "tal_sickotoy", withTalentId: "tal_inna" } }).callModel);
  expect((await ask(data)).query.projectFacts?.talentId).toBe("tal_sickotoy");
  const duplicate = { ...data.talents[0], id: "tal_another", name: "Another (SICKOTOY)" };
  expect((await ask({ ...data, talents: [duplicate, ...data.talents] })).query.unverified).toEqual([text]);
  expect(talentMentions("Andra Gogan & Carla’s Dreams", data).ids).toEqual(new Set(["tal_andra_gogan", "tal_carlas_dreams"]));
});

it.each(["Teo Zeciu", "Theo Zeciu", "Theo Zecui"])("keeps the complete name %s with a stage alias", async (name) => {
  const projectFacts = { kind: "relationship", talentId: "tal_theo_zeciu", withTalentId: "tal_iraffael" };
  const model = fakeModel({ projectFacts });
  const result = await interpret(`Ce legătură există între ${name} și iRaphahell?`, data, TODAY, model.callModel);
  expect(result.query.projectFacts).toEqual(projectFacts);
  expect(model.sent).toHaveLength(1);
});

it("keeps exact aliases distinct from adjacent names and declines a tied spelling", () => {
  expect(talentMentions("Teo și Theo Rose", data).ids).toEqual(new Set(["tal_teo_teohari", "tal_theo_rose"]));
  expect(talentMentions("Andra Gogna și Andra", data).ids).toEqual(new Set(["tal_andra_gogan", "tal_andra"]));
  const other = { ...data.talents[0], id: "tal_other", name: "Leo Zeciu" };
  const snapshot = { ...data, talents: [...data.talents, other] };
  expect(talentMentions("Teo Zeciu", snapshot).ambiguous).toBe(true);
  expect(talentMentions("Leo Zeciu", snapshot).ids).toEqual(new Set(["tal_other"]));
});

it.each(["Ce legătură există între Alex și Delia?", "Who worked with Theo?", "Fără Irina"])(
  "asks before inference when a first name alone could mean several Talents in %s", async text => {
    const model = fakeModel({ anchorType: "talent", anchorId: "tal_alex_velea" });
    const answer = await interpret(text, data, TODAY, model.callModel, undefined, current);
    expect(answer.warnings[0]?.params).toEqual({ reason: "clarify" });
    expect(model.sent).toHaveLength(0);
  });

it.each(["Fără Delia", "Also exclude Delia", "Dintre ei, scoate-o pe Delia"])(
  "does not drop the Anchor and turn a group into people for %s", async text => {
    const model = fakeModel({ mode: "refine", anchorType: null, anchorId: null, excludeTalentIds: ["tal_inna", "tal_delia"] });
    const result = await interpret(text, data, TODAY, model.callModel, undefined, current);
    expect(result.warnings[0]?.params).toEqual({ reason: "clarify" });
    expect(result.query.unverified).toEqual([text]);
  });

it("cannot remove a fixed participant to validate an exclusion", async () => {
  const fixed = fillQueryDefaults({ anchorType: "talent", anchorId: "tal_delia", resultType: "projects",
    additionalTalentIds: ["tal_sickotoy", "tal_smiley"] });
  const model = fakeModel({ mode: "refine", additionalTalentIds: ["tal_smiley"], excludeTalentIds: ["tal_sickotoy"] });
  const result = await interpret("Exclude Alex Cotoi", data, TODAY, model.callModel, undefined, fixed);
  expect(result.warnings[0]?.params).toEqual({ reason: "clarify" });
});

it("keeps the entire group and previous exclusions even when only the new exclusions are returned", async () => {
  const ids = ["tal_sickotoy", "tal_connect_r"];
  const model = fakeModel({ mode: "refine", groupConditions: [], resultType: "people", excludeTalentIds: ids });
  const answer = await interpret("Fără externi, SICKOTOY și Connect R", data, TODAY, model.callModel, undefined, current);
  expect(answer.query).toEqual({ ...current, includeExternal: false, excludeTalentIds: ["tal_inna", ...ids] });
});

it("retries an incomplete alias list and keeps other requested filters", async () => {
  const partial = { mode: "refine", excludeTalentIds: ["tal_andra_gogan"] };
  const model = fakeModel(partial, { ...partial, excludeTalentIds: ["tal_andra_gogan", "tal_iraffael"] });
  const result = await interpret("Exclude Andra Gogan and iRaphahell", data, TODAY, model.callModel, undefined, current);
  expect(model.sent).toHaveLength(2);
  expect(result.query.excludeTalentIds).toEqual(["tal_inna", "tal_andra_gogan", "tal_iraffael"]);
  const mixed = fakeModel({ mode: "refine", platforms: ["tiktok"], excludeTalentIds: ["tal_smiley"] });
  const next = await interpret("Also exclude Smiley and only on TikTok", data, TODAY, mixed.callModel, undefined, current);
  expect(next.query).toEqual({ ...current, platforms: ["tiktok"], excludeTalentIds: ["tal_inna", "tal_smiley"] });
});

it("allows an explicit reset and independent new searches", async () => {
  const reset = fakeModel({ mode: "refine", excludeTalentIds: [] });
  const result = await interpret("Include INNA again", data, TODAY, reset.callModel, undefined, current);
  expect(result.query).toEqual({ ...current, excludeTalentIds: [] });
  const fresh = fakeModel({ mode: "new", anchorType: "talent", anchorId: "tal_smiley", excludeTalentIds: ["tal_delia"] });
  const next = await interpret("Find collaborators for Smiley without Delia", data, TODAY, fresh.callModel, undefined, current);
  expect(next.query.excludeTalentIds).toEqual(["tal_delia"]);
  expect(next.query.anchorId).toBe("tal_smiley");
});

it("keeps earlier exclusions on a compound edit and refuses a recast hidden in it", async () => {
  const edit = { mode: "refine", platforms: ["tiktok"], excludeTalentIds: ["tal_smiley"] };
  const model = fakeModel(edit, { ...edit, anchorType: null, anchorId: null, excludeTalentIds: ["tal_delia"] });
  const ask = (text: string) => interpret(text, data, TODAY, model.callModel, undefined, current);
  expect((await ask("Fără Smiley, doar pe TikTok")).query).toEqual({ ...current, platforms: ["tiktok"],
    excludeTalentIds: ["tal_inna", "tal_smiley"] });
  expect((await ask("Fără Delia, doar pe TikTok")).warnings[0]?.params).toEqual({ reason: "clarify" });
});

it("checks all current catalogue names and aliases without an accidental collision", () => {
  for (const { id, name } of data.talents) {
    for (const alias of new Set([name, ...talentNames(name)])) {
      const mentions = talentMentions(`Ce legătură are ${alias}?`, data);
      expect(mentions.ambiguous, alias).toBe(false);
      expect(mentions.ids, alias).toEqual(new Set([id]));
    }
  }
});
