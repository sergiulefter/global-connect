import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { testData } from "../../engine/testData";
import type { Condition } from "../../shared/condition";
import { fillQueryDefaults } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret, interpretedSchema } from "./interpret";

const data = loadDataset("data/seed");
const date = "2026-12-17";
const rule = { operator: "at_least", count: 1, condition: { field: "skillIds", value: "skl_improvisation" } } as const;
const guests = { resultType: "groups", anchorType: "project", anchorId: "prj_testul_poligraf", roles: ["guest"] } as const;
const current = fillQueryDefaults({ ...guests, roles: ["guest"], groupConditions: [rule] });

it.each([
  "Caut doi invitați noi pentru Testul Poligraf. Unul să improvizeze bine.",
  "Find two new Testul Poligraf guests. At least one must be good at improvisation.",
])("requires improvisation from one guest without requiring it from both in %s", async text => {
  const model = fakeModel({ ...guests, skillIds: ["skl_improvisation"] });
  const { query } = await interpret(text, data, date, model.callModel);
  expect(model.sent).toHaveLength(1);
  expect(query).toEqual(current);
});

it("keeps live singing as a member minimum and leaves unrelated shared Skills alone", () => {
  const skillIds = ["skl_live_singing"];
  const output = { resultType: "groups", skillIds };
  const schema = interpretedSchema(data, "Find a pair. One must sing live.");
  const query = schema.parse(output).query;
  expect(query.skillIds).toEqual([]);
  expect(query.groupConditions).toEqual([{ ...rule, condition: { field: "skillIds", value: skillIds[0] } }]);
  const both = interpretedSchema(data, "Find a pair. Both must sing live.").parse(output).query;
  expect(both.skillIds).toEqual(skillIds);
  expect(both.groupConditions).toEqual([]);
});

it("keeps unchanged rules, supports a replacement and clears group requirements on a mode change", () => {
  const follow = (text: string, patch: object) =>
    interpretedSchema(data, text, current).parse({ mode: "refine", ...patch }).query;
  expect(follow("Fără externi", { includeExternal: false }).groupConditions).toEqual([rule]);
  expect(follow("Only one should improvise", { groupConditions: [{ ...rule, operator: "exactly" }] })
    .groupConditions[0].operator).toBe("exactly");
  expect(follow("Now give me individual options", { resultType: "people" }).groupConditions).toEqual([]);
  expect(follow("Remove the skill requirement", { groupConditions: [] }).groupConditions).toEqual([]);
});

it("distinguishes credits from members and guards identities in counted history", () => {
  const text = "Find two guests with at least one credit.";
  const schema = interpretedSchema(data, text);
  expect(schema.safeParse({ ...guests, condition: { history: { min: 1 } } }).success).toBe(true);
  const partner = interpretedSchema(data, "Find two guests. At least one must have worked with MIRA.");
  const answer = (withTalentId: string) => ({ ...guests, groupConditions: [{ ...rule, condition: { history: { withTalentId } } }] });
  expect(partner.safeParse(answer("tal_mira")).success).toBe(true);
  expect(partner.safeParse(answer("tal_delia")).success).toBe(false);
});

it("pauses without leaving a broad campaign condition to resume", () => {
  const text = "Find a pair with at most one member with a NIBIRU campaign.";
  const query = interpretedSchema(data, text, undefined, date).parse({ resultType: "groups",
    groupConditions: [{ operator: "at_most", count: 1, condition: { history: {
      projectId: "prj_nibiru", types: ["brand_campaign"],
    } } }] }).query;
  expect(query.unverified).toEqual([text]);
  expect(query.groupConditions).toEqual([]);
});

it("counts actual external status and preserves explicit division requests", () => {
  const members = { resultType: "groups", groupSize: 3, groupConditions: [{ operator: "exactly", count: 1,
    condition: { field: "divisionIds", value: "div_externi" } }] };
  for (const text of ["Caut trei invitați, exact unul să fie extern.", "Find a trio with exactly one external guest."]) {
    const { query } = interpretedSchema(data, text).parse(members);
    expect(query.groupConditions[0].condition).toEqual({ field: "external", value: "yes" });
  }
  expect(interpretedSchema(data, "A trio with exactly one from the external division.").parse(members).query.groupConditions)
    .toEqual(members.groupConditions);
});

it.each(["Recommend a host and a guest", "Recomandă-mi o gazdă și un invitat."])(
  "recovers two different Roles even after an unrelated refusal for %s", async text => {
    const { query, warnings } = await interpret(text, data, date, fakeModel({ outOfScope: "campaign_brief" }).callModel);
    expect(warnings).toEqual([]);
    expect(query).toEqual(fillQueryDefaults({ roleSlots: ["host", "guest"] }));
  });

it.each([
  ["Find two guests with at least one credit.", 2, { min: 1 }],
  ["Caut trei invitați cu cel puțin două apariții.", 3, { min: 2 }],
  ["Find two guests with exactly three credits each.", 2, { min: 3, max: 3 }],
] as const)("counts credits separately for every guest in %s", (text, groupSize, history) => {
  const groupConditions = [{ ...rule, condition: { history } }];
  const { query } = interpretedSchema(data, text).parse({ resultType: "groups", groupSize, roles: ["guest"], groupConditions });
  expect(query).toEqual(fillQueryDefaults({ groupSize, roles: ["guest"], condition: { history } }));
});

it("keeps a member minimum and a credit minimum separate", () => {
  const groupConditions = [{ ...rule, condition: { history: { min: 2 } } }];
  const question = "Find two guests. At least one must have at least two credits.";
  expect(interpretedSchema(data, question).parse({ resultType: "groups", roles: ["guest"], groupConditions })
    .query.groupConditions).toEqual(groupConditions);
});

it("keeps common criteria when recovering another member from two minima", () => {
  const live = { field: "skillIds", value: "skl_live_singing" };
  const groupConditions = [{ ...rule, condition: live }, rule];
  const schema = interpretedSchema(data, "Find two internal guests. One must sing live and the other must improvise.");
  const { query } = schema.parse({ ...guests, includeExternal: false, groupConditions });
  expect(query).toEqual(fillQueryDefaults({ ...guests, roles: ["guest"], includeExternal: false,
    positions: [{ field: "skillIds", value: "skl_live_singing" }, rule.condition] }));
});

it.each(["Find two guests with one song and another video.", "Caut doi invitați cu o piesă și un videoclip."])(
  "asks before distributing credits in %s", async text => {
    const model = fakeModel();
    const ask = async (question: string) => interpret(question, data, date, model.callModel);
    const result = await ask(text);
    expect(result.query.unverified).toEqual([text]);
    expect(result.warnings[0].params).toEqual({ reason: "guest_credits" });
    const credits: Condition[] = [{ history: { types: ["song"] } }, { history: { types: ["music_video"] } }];
    expect(result.nearest).toEqual([
      fillQueryDefaults({ roles: ["guest"], condition: { and: credits } }),
      fillQueryDefaults({ roles: ["guest"], positions: credits }),
    ]);
    const each = await ask("Find two guests, each with a song and a music video.");
    const split = await ask("Caut doi invitați, unul cu o piesă și celălalt cu un videoclip.");
    expect(each).toEqual({ query: result.nearest![0], warnings: [] });
    expect(split).toEqual({ query: result.nearest![1], warnings: [] });
    expect(model.sent).toHaveLength(0);
  });

it("preserves extra requirements in longer guest briefs", async () => {
  const model = fakeModel({ resultType: "groups", roles: ["guest"], platforms: ["youtube"],
    positions: [{ history: { types: ["song"] } }, { history: { types: ["music_video"] } }] });
  const result = await interpret("Find two guests, one with a song and the other with a music video, both on YouTube.",
    data, date, model.callModel);
  expect(result.query.platforms).toEqual(["youtube"]);
  expect(result.query.positions).toHaveLength(2);
});

it("distinguishes overlapping minima, separate positions and per-guest credits on a small roster", async () => {
  const live = { field: "skillIds", value: "skl_live_singing" };
  const groupConditions = [{ ...rule, condition: live }, rule];
  const roster = testData({
    talents: [
      { id: "a", roles: ["guest"], skills: [live.value, rule.condition.value] },
      { id: "b", roles: ["guest"] },
      { id: "c", roles: ["guest"], skills: [rule.condition.value] },
    ],
    projects: [{ id: "song", type: "song", talents: ["a"] }, { id: "video", type: "music_video", talents: ["a", "c"] }],
  });
  const pairs = (text: string) => {
    const { query } = interpretedSchema(roster, text).parse({ resultType: "groups", groupConditions });
    return runEngine(query, roster, date).opportunities.map(o => o.id).sort();
  };
  expect(pairs("Find a pair. One must sing live, the other must improvise.")).toEqual(["a+c"]);
  expect(pairs("Find a pair. At least one must sing live and at least one must improvise.")).toEqual(["a+b", "a+c"]);
  expect(pairs("Find two guests with at least one credit.")).toEqual(["a+c"]);
  const result = await interpret("Find two guests with one song and another video.", roster, date, fakeModel().callModel);
  const [each, split] = result.nearest!;
  expect(runEngine(each, roster, date).opportunities).toEqual([]);
  expect(runEngine(split, roster, date).opportunities.map(o => o.positionTalentIds)).toEqual([["a", "c"]]);
});
