import { expect, it } from "vitest";
import { fillQueryDefaults } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret, interpretedSchema } from "./interpret";

const data = loadDataset("data/seed");
const date = "2026-12-17";
const rule = { operator: "at_least", count: 1, condition: { field: "skillIds", value: "skl_improvisation" } } as const;
const guests = { resultType: "groups", anchorType: "project", anchorId: "prj_testul_poligraf", roles: ["guest"] } as const;
const current = fillQueryDefaults({ ...guests, roles: ["guest"], groupConditions: [rule] });

it("keeps the reading of the model when its member count differs from the question", async () => {
  const model = fakeModel({ ...guests, skillIds: ["skl_improvisation"] });
  const { query } = await interpret("Caut doi invitați noi pentru Testul Poligraf. Unul să improvizeze bine.", data, date, model.callModel);
  expect(model.sent).toHaveLength(1);
  expect(query.skillIds).toEqual(["skl_improvisation"]);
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
