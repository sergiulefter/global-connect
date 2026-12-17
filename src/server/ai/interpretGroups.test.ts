import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { fillQueryDefaults } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret, interpretedSchema } from "./interpret";

const data = loadDataset("data/seed");
const date = "2026-12-17";
const rule = { operator: "at_least", count: 1, condition: { field: "skillIds", value: "skl_improvisation" } } as const;
const guests = { resultType: "groups", anchorType: "project", anchorId: "prj_testul_poligraf", roles: ["guest"] } as const;
const current = fillQueryDefaults({ ...guests, roles: ["guest"], groupConditions: [rule] });

it.each(["Caut doi invitați noi pentru Testul Poligraf. Unul să improvizeze bine.",
  "Caut doi invitati pentru Testul Poligraf. Cel putin unul sa improvizeze bine.",
  "Find two new Testul Poligraf guests. At least one must be good at improvisation.",
  "I want two guests. One must improvise."])("retries a common skill filter for %s", async (text) => {
  const model = fakeModel({ ...guests, skillIds: ["skl_improvisation"] }, { ...guests, groupConditions: [rule] });
  const result = await interpret(text, data, date, model.callModel);
  expect(model.sent[1].user).toContain("groupConditions");
  expect(result.query).toEqual(current);
  expect(runEngine(result.query, data, date).opportunities).toHaveLength(10);
});

it("checks exact counts and rejects repeating the condition on everyone", () => {
  const schema = interpretedSchema(data, "Find a trio. Exactly two must improvise.");
  const answer = { resultType: "groups", groupSize: 3, groupConditions: [{ ...rule, operator: "exactly", count: 2 }] };
  expect(schema.safeParse(answer).success).toBe(true);
  expect(schema.safeParse({ ...answer, groupConditions: [rule] }).success).toBe(false);
  expect(schema.safeParse({ ...answer, skillIds: ["skl_improvisation"] }).success).toBe(false);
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
  const query = interpretedSchema(data, text, undefined, false, date).parse({ resultType: "groups",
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

it("checks multiple counts without confusing the number of people with the number of credits", () => {
  const schema = interpretedSchema(data, "Find a trio. Exactly two on TikTok, at most one with at least two credits.");
  const counted = [
    { operator: "exactly", count: 2, condition: { field: "platforms", value: "tiktok" } },
    { operator: "at_most", count: 1, condition: { history: { min: 2 } } },
  ];
  const parse = (groupConditions: typeof counted) => schema.safeParse({ resultType: "groups", groupSize: 3, groupConditions });
  expect(parse(counted).success).toBe(true);
  expect(parse(counted.slice(0, 1)).success).toBe(false);
  expect(parse([{ ...counted[0], count: 1 }, counted[1]]).success).toBe(false);
});
