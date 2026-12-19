import { expect, it } from "vitest";
import { fillQueryDefaults } from "../../shared/query";
import { data, TODAY } from "./pitchCards";
import { fakeModel } from "./fakeModel";
import { interpret } from "./interpret";
import { talentMentions } from "./interpretNames";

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
