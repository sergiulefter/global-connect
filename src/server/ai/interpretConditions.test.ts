import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { testData } from "../../engine/testData";
import { fillQueryDefaults } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret, interpretedSchema } from "./interpret";

const data = loadDataset("data/seed");
const today = "2026-12-13";
const programme = { history: { projectId: "prj_nibiru", scope: "descendants", min: 1 } } as const;
const unavailable = { not: { history: { projectId: "prj_nibiru", types: ["brand_campaign"], min: 1 } } };
const current = fillQueryDefaults({ intent: "facts", condition: programme });

it.each(["Recommend singers for a new campaign who appeared in NIBIRU programmes.",
  "Recomandă interpreți pentru o campanie nouă care au apărut în programele NIBIRU."])(
  "keeps the planned campaign when the model returns only the previous appearance for %s", async (text) => {
    const model = fakeModel({ intent: "rank", condition: programme, talentTypes: ["singer"] });
    const { query } = await interpret(text, data, today, model.callModel);
    expect(query).toMatchObject({ resultType: "people", projectType: "brand_campaign", condition: programme });
    const rows = runEngine(query, data, today).opportunities;
    expect(rows).toHaveLength(10);
    expect(rows.every((row) => row.members.length === 1)).toBe(true);
  },
);

it("preserves explicit groups, requested slots, group sizes and refinements", () => {
  for (const [text, fields] of [
    ["Recommend a pair of singers", { talentTypes: ["singer"] }],
    ["Recomandă trei interpreți", { groupSize: 3 }],
    ["Recommend a host and a guest", { roleSlots: ["host", "guest"] }],
  ] as const) {
    expect(interpretedSchema(data, text).parse({ intent: "rank", ...fields }).query.resultType).toBe("groups");
  }
  const group = fillQueryDefaults({ roleSlots: ["host", "guest"] });
  expect(interpretedSchema(data, "Only singers", group).parse({ mode: "refine", talentTypes: ["singer"] }).query)
    .toMatchObject({ resultType: "groups", roleSlots: group.roleSlots });
  expect(interpretedSchema(data, "Recommend singers from the group", group)
    .parse({ mode: "new", talentTypes: ["singer"], includeExternal: false }).query.resultType).toBe("people");
});

it("pauses on a literal unknown Brand supplied as an id, without retrying or keeping its predicate", async () => {
  const model = fakeModel({ intent: "rank", talentTypes: ["singer"],
    condition: { history: { brandId: "ExampleCo", types: ["brand_campaign"] } } });
  const { query } = await interpret("Recomandă interpreți care au lucrat cu ExampleCo.", data, today, model.callModel);
  expect(model.sent).toHaveLength(1);
  expect(query).toMatchObject({ resultType: "people", unverified: ["ExampleCo"], condition: null });
  expect(runEngine(query, data, today).opportunities).toEqual([]);
  expect(runEngine({ ...query, unverified: [] }, data, today).opportunities).toHaveLength(10);
});

it("still rejects invented references and known names in place of catalogue ids", () => {
  const withBrand = testData({
    talents: [{ id: "tal_a" }],
    brands: [{ id: "brd_brizzo_fizz", categoryId: "cat_soft_drinks" }],
    projects: [{ id: "prj_camp", type: "brand_campaign", brandId: "brd_brizzo_fizz", talents: [["tal_a", "featured"]] }],
  });
  withBrand.brands[0].name = "Brizzo Fizz";
  for (const brandId of ["brd_invented", "NotMentioned", "Brizzo Fizz"]) {
    const schema = interpretedSchema(withBrand, "Who worked with Brizzo Fizz or brd_invented?");
    expect(schema.safeParse({ intent: "facts", condition: { history: { brandId } } }).success).toBe(false);
  }
});

it("drops a placeholder EXISTS for the unresolved collaborator", () => {
  const { query } = interpretedSchema(data, "Recommend singers who previously worked with ExampleCo.")
    .parse({ intent: "rank", talentTypes: ["singer"], unknownNames: ["ExampleCo"],
      unverified: ["ExampleCo"], condition: { history: { min: 1 } } });
  expect(query).toMatchObject({ unverified: ["ExampleCo"], condition: null, resultType: "people" });
});

it("one removal resumes the previous 44 Talents, including when a refinement replaces the condition", async () => {
  const text = "And who never worked on a NIBIRU campaign?";
  for (const condition of [{ and: [programme, unavailable] }, unavailable, { or: [programme, unavailable] }]) {
    const model = fakeModel({ mode: "refine", condition });
    const { query } = await interpret(text, data, today, model.callModel, undefined, current);
    expect(query).toEqual({ ...current, unverified: [text] });
    expect(runEngine({ ...query, unverified: [] }, data, today).facts).toHaveLength(44);
  }
});

it("keeps a valid campaign and unrelated conditions when removing an unavailable history branch", async () => {
  const withCampaign = testData({
    talents: [{ id: "tal_a" }, { id: "tal_b" }],
    brands: [{ id: "brd_a", categoryId: "cat_a" }],
    projects: [
      { id: "prj_nibiru", type: "live_show", status: "active", startDate: "2025-07-29", talents: [["tal_a", "producer"]] },
      { id: "prj_nibiru_show", type: "live_show", status: "finished", parentId: "prj_nibiru", startDate: "2026-07-20", talents: [["tal_a", "lead"], ["tal_b", "lead"]] },
      { id: "prj_camp_a", type: "brand_campaign", status: "finished", brandId: "brd_a", startDate: "2025-06-01", talents: [["tal_a", "featured"]] },
    ],
  });
  withCampaign.projects[0].title = "NIBIRU";
  const campaign = { history: { types: ["brand_campaign"] } };
  const condition = { and: [programme, { or: [unavailable, campaign] }] };
  const { query } = await interpret("Who appeared in programmes and a campaign but never worked on a NIBIRU campaign?",
    withCampaign, today, fakeModel({ intent: "facts", condition }).callModel);
  expect(query.unverified).toHaveLength(1);
  expect(query.condition).toEqual({ and: [programme, campaign] });
  expect(runEngine({ ...query, unverified: [] }, withCampaign, today).facts?.map((f) => f.talentId)).toEqual(["tal_a"]);
});

it("retains a real history test when an excluded name only causes a warning", () => {
  const { query } = interpretedSchema(data, "Recommend anyone with a credit, excluding Sam Nobody.")
    .parse({ intent: "rank", unknownNames: ["Sam Nobody"], condition: { history: { min: 1 } } });
  expect(query).toMatchObject({ unverified: [], condition: { history: { min: 1 } } });
});
