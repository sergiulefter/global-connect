import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { testData } from "../../engine/testData";
import type { HistoryFilter } from "../../shared/condition";
import { fillQueryDefaults } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret, interpretedSchema } from "./interpret";

const data = loadDataset("data/seed");
const today = "2026-12-13";
const programme = { history: { projectId: "prj_nibiru", scope: "descendants" } };

it("validates a nested condition and retains it when refining a factual answer", async () => {
  const model = fakeModel({ intent: "facts", condition: programme },
    { mode: "refine", platforms: ["tiktok"], divisionIds: ["div_global_talent_united"], condition: { not: programme } });
  const first = await interpret("Who appears in NIBIRU programmes?", data, today, model.callModel);
  expect(runEngine(first.query, data, today).facts).toHaveLength(44);
  const next = await interpret("Din GTU cu TikTok, fără participări acolo", data, today, model.callModel, undefined, first.query);
  expect(next.query.intent).toBe("facts");
  expect(runEngine(next.query, data, today).facts).toHaveLength(10);
  expect(model.sent[1].user).toContain("descendants");
});

it("distinguishes an undocumented campaign from absence in documented programmes", async () => {
  const model = fakeModel({});
  for (const text of ["Cine nu a făcut campanie NIBIRU?", "Who has never worked on a NIBIRU campaign?"]) {
    const { query } = await interpret(text, data, today, model.callModel);
    expect(query.unverified).toEqual([text]);
    expect(runEngine(query, data, today).opportunities).toEqual([]);
  }
  expect(model.sent).toEqual([]);
});

it("rejects invented evidence, unknown nested ids and a stand-in for factual history", () => {
  const schema = interpretedSchema(data, "Who appeared in the ExampleCo campaign?");
  for (const patch of [
    { unverified: ["invented"] },
    { condition: { not: { history: { brandId: "brd_unknown" } } } },
    { anchorType: "genre", anchorId: "gen_trap", unknownNames: ["ExampleCo"], unknownStart: "ExampleCo" },
  ]) expect(schema.safeParse({ intent: "facts", ...patch }).success).toBe(false);
  expect(schema.parse({ intent: "facts", unknownNames: ["ExampleCo"] }).query.unverified).toEqual(["ExampleCo"]);
});

it("keeps the profile and Role slots while refining the casting period", () => {
  const current = fillQueryDefaults({ profile: "music", roleSlots: ["lead", "featured"] });
  const schema = interpretedSchema(data, "next January", current);
  const { query } = schema.parse({ mode: "refine", periodStart: "2027-01-01", periodEnd: "2027-01-31" });
  expect(query).toMatchObject({ profile: "music", roleSlots: ["lead", "featured"] });
});

it("keeps programme appearances separate from unrelated campaigns and future casting", async () => {
  const withCampaigns = testData({
    talents: [{ id: "tal_a", type: "singer" }, { id: "tal_b", type: "singer" }],
    brands: [{ id: "brd_a", categoryId: "cat_a" }],
    projects: [
      { id: "prj_nibiru", type: "live_show", status: "active", startDate: "2025-07-29", talents: [["tal_a", "producer"]] },
      { id: "prj_nibiru_show", type: "live_show", status: "finished", parentId: "prj_nibiru", startDate: "2026-07-20", talents: [["tal_a", "lead"], ["tal_b", "lead"]] },
      { id: "prj_camp_a", type: "brand_campaign", status: "finished", brandId: "brd_a", startDate: "2025-06-01", talents: [["tal_a", "featured"]] },
    ],
  });
  withCampaigns.projects[0].title = "NIBIRU";
  const condition = { and: [programme, { history: { types: ["brand_campaign"] } }] };
  const model = fakeModel({ intent: "facts", condition }, { intent: "facts", condition },
    { resultType: "people", talentTypes: ["singer"], condition: programme, projectType: "brand_campaign" });
  for (const question of ["Who appeared in NIBIRU programmes and has worked on any brand campaign?",
    "Cine a fost la NIBIRU și a făcut și o campanie pentru orice brand?"]) {
    const { query } = await interpret(question, withCampaigns, today, model.callModel);
    expect(runEngine(query, withCampaigns, today).facts?.map((f) => f.talentId)).toEqual(["tal_a"]);
  }
  const { query } = await interpret("Recommend singers for a new campaign who appeared in NIBIRU programmes.", withCampaigns, today, model.callModel);
  expect(query.intent).toBe("rank");
  expect(runEngine(query, withCampaigns, today).opportunities.length).toBeGreaterThan(0);
  expect(model.sent).toHaveLength(3);
});

it("keeps existing filters while pausing an unverifiable follow-up", async () => {
  const current = fillQueryDefaults({ intent: "facts", condition: { history: { projectId: "prj_nibiru", scope: "descendants" } },
    platforms: ["tiktok"], divisionIds: ["div_global_talent_united"] });
  const model = fakeModel({ mode: "refine" });
  const text = "And who never worked on a NIBIRU campaign?";
  const { query } = await interpret(text, data, today, model.callModel, undefined, current);
  expect(query).toEqual({ ...current, unverified: [text] });
  expect(runEngine({ ...query, unverified: [] }, data, today).facts).toHaveLength(3);
});

it("pauses ranked searches when only unknownNames identifies the missing history", async () => {
  for (const text of ["Recommend singers who previously worked with ExampleCo.", "Recomandă interpreți care au lucrat cu ExampleCo."]) {
    const model = fakeModel({ resultType: "people", talentTypes: ["singer"], unknownNames: ["ExampleCo"] });
    const { query } = await interpret(text, data, today, model.callModel);
    expect(query.unverified).toEqual(["ExampleCo"]);
    expect(runEngine(query, data, today).opportunities).toEqual([]);
  }
  const { query } = interpretedSchema(data, "Only those who worked with ExampleCo", fillQueryDefaults({ resultType: "people" }))
    .parse({ mode: "refine", unknownNames: ["ExampleCo"] });
  expect(query.unverified).toEqual(["ExampleCo"]);
});

it("keeps an explicit exclusion or a future campaign stand-in as a warning", () => {
  const { query } = interpretedSchema(data, "Who fits a campaign for ExampleCo, excluding Sam Nobody?")
    .parse({ anchorType: "genre", anchorId: "gen_trap", unknownNames: ["ExampleCo", "Sam Nobody"], unknownStart: "ExampleCo" });
  expect(query.unverified).toEqual([]);
});

it("removes a historical stand-in before a ranked search can resume", () => {
  const { query, unknownStart } = interpretedSchema(data, "Recommend singers who previously worked with ExampleCo.")
    .parse({ anchorType: "genre", anchorId: "gen_trap", unknownNames: ["ExampleCo"], unknownStart: "ExampleCo" });
  expect(query).toMatchObject({ unverified: ["ExampleCo"], anchorType: null, anchorId: null, resultType: "people" });
  expect(unknownStart).toBeNull();
});

it("respects newly documented campaign coverage in Active Data", async () => {
  const condition = { history: { projectId: "prj_nibiru", types: ["brand_campaign"] } };
  const model = fakeModel({ intent: "facts", condition });
  const updated = testData({
    talents: [{ id: "tal_a" }],
    brands: [{ id: "brd_a", categoryId: "cat_a" }],
    projects: [
      { id: "prj_nibiru", type: "live_show", status: "active", startDate: "2025-07-29", talents: [["tal_a", "producer"]] },
      { id: "prj_camp_nibiru", type: "brand_campaign", status: "finished", parentId: "prj_nibiru", brandId: "brd_a", startDate: "2026-07-01", talents: [["tal_a", "featured"]] },
    ],
  });
  updated.projects[0].title = "NIBIRU";
  const { query } = await interpret("Cine a făcut campanie NIBIRU?", updated, today, model.callModel);
  expect(query.unverified).toEqual([]);
  expect(runEngine(query, updated, today).facts).toHaveLength(1);
});

const vocal: HistoryFilter = { types: ["music_video"], roles: ["lead", "featured"], withRoles: ["lead", "featured"], withTalentId: "tal_mira" };
const mira = fillQueryDefaults({ intent: "facts", condition: { history: vocal } });

it("retries a valid but unrelated collaborator id, including inside a nested condition", async () => {
  const wrong = { intent: "facts", condition: { not: { history: { ...vocal, withTalentId: "tal_andra" } } } };
  const model = fakeModel(wrong, { intent: "facts", condition: { history: vocal } });
  const result = await interpret("Cu cine a cântat MIRA în videoclipuri?", data, today, model.callModel);
  expect(model.sent[1].user).toContain("history.withTalentId");
  expect(result.query).toEqual(mira);
  expect(interpretedSchema(data, "Who worked with Andra Gogan?").safeParse(wrong).success).toBe(false);
});

it.each(["Dintre ei, cu cine a lansat după 2023?", "Among them, who released music after 2023?"])(
  "keeps both vocal roles and applies the date to the same collaboration in %s", async (question) => {
    const condition = { history: { from: "2024-01-01", types: ["music_video"] } };
    const model = fakeModel({ mode: "new", condition }, { mode: "refine", condition });
    const answer = await interpret(question, data, today, model.callModel, undefined, mira);
    expect(answer.query).toEqual({ ...mira, condition: { history: { ...vocal, from: "2024-01-01" } } });
  },
);

it("preserves nested conditions when adding another criterion, and allows an independent new search", () => {
  const before = fillQueryDefaults({ intent: "facts", condition: { not: mira.condition! } });
  const condition = { field: "external", value: "no" };
  const subset = interpretedSchema(data, "Among them, which are internal?", before);
  expect(subset.parse({ mode: "refine", condition }).query.condition).toEqual({ and: [before.condition, condition] });
  expect(subset.safeParse({ mode: "refine", condition: null }).success).toBe(false);
  const fresh = interpretedSchema(data, "Who has collaborated with Andra?", before);
  const other = { history: { withTalentId: "tal_andra" } };
  expect(fresh.parse({ mode: "new", intent: "facts", condition: other }).query.condition).toEqual(other);
});

it.each(["Cu cine a cântat MIRA în videoclipuri?", "Who did MIRA sing with in music videos?"])(
  "requires vocal credits on both sides for %s", (question) => {
    const { query } = interpretedSchema(data, question).parse({ intent: "facts",
      condition: { history: { types: ["music_video"], withTalentId: "tal_mira" } } });
    expect(query).toEqual(mira);
  },
);

it("uses featured credits even when the profile skill is missing", async () => {
  const skill = "skl_music_feature_credit";
  const sample = { ...data, talentSkills: data.talentSkills.filter((s) => s.skillId !== skill) };
  const model = fakeModel({ intent: "facts", condition: { field: "skillIds", value: skill } },
    { intent: "facts", skillIds: [skill] });
  for (const question of ["Cine a avut credit featured pe o piesă sau într-un videoclip?",
    "Who was credited as featured on a song or music video?"]) {
    const { query } = await interpret(question, sample, today, model.callModel);
    expect(query.condition).toEqual({ history: { types: ["song", "music_video"], roles: ["featured"] } });
    expect(query.skillIds).toEqual([]);
    const facts = runEngine(query, sample, today).facts!;
    expect(facts.length).toBeGreaterThan(0);
    expect(facts.every((f) => f.credits.length && f.credits.every((c) => c.role === "featured"))).toBe(true);
  }
});

it("does not accept an unrelated list of music credits after losing the named partner", () => {
  const schema = interpretedSchema(data, "Cu cine a cântat MIRA în videoclipuri?");
  expect(schema.safeParse({ intent: "facts", condition: { history: { types: ["music_video"] } } }).success).toBe(false);
});

it("rejects broadening a factual subset by dropping filters outside the history condition", () => {
  const before = fillQueryDefaults({ ...mira, includeExternal: false, excludeTalentIds: ["tal_delia"],
    platforms: ["youtube", "tiktok"], skillIds: ["skl_live_singing"] });
  const schema = interpretedSchema(data, "Dintre ei, doar cei de pe YouTube.", before);
  for (const patch of [{ includeExternal: true }, { excludeTalentIds: [] }, { skillIds: [] },
    { platforms: [] }, { platforms: ["youtube", "instagram"] }]) {
    expect(schema.safeParse({ mode: "refine", ...patch }).success).toBe(false);
  }
  expect(schema.parse({ mode: "refine", platforms: ["youtube"] }).query).toEqual({ ...before, platforms: ["youtube"] });
});

it("keeps the negation on an absence of featured credits", () => {
  const { query } = interpretedSchema(data, "Cine nu a avut credit featured pe o piesă?")
    .parse({ intent: "facts", skillIds: ["skl_music_feature_credit"] });
  expect(query.condition).toEqual({ not: { history: { types: ["song"], roles: ["featured"] } } });
});

it("narrows overlapping media and roles even when the model repeats the previous clause", () => {
  const added = { history: { from: "2024-01-01", types: ["song", "music_video"], status: "finished",
    roles: ["lead", "featured", "director"], withTalentId: "tal_mira", withRoles: ["featured", "lead", "producer"] } };
  const schema = interpretedSchema(data, "Among them, who released music after 2023?", mira);
  for (const condition of [added, { and: [mira.condition, added] }]) {
    const { query } = schema.parse({ mode: "refine", condition });
    expect(query.condition).toEqual({ history: { ...vocal, from: "2024-01-01", status: "finished" } });
    expect(runEngine(query, data, today).facts?.map((row) => row.talentId)).toEqual(["tal_rares"]);
  }
});

it("keeps a separately requested later release independent from the original video", () => {
  const condition = { history: { from: "2024-01-01", types: ["song", "music_video"] } };
  const schema = interpretedSchema(data, "Among them, who also released other music after 2023?", mira);
  const { query } = schema.parse({ mode: "refine", condition });
  expect(query.condition).toEqual({ and: [mira.condition, condition] });
  expect(runEngine(query, data, today).facts?.map((row) => row.talentId)).toContain("tal_bvcovia");
});

it.each(["Cine apare în programele NIBIRU?", "Who participated in the NIBIRU programmes?"])(
  "keeps all credited Talents when the model imports an internal-only restriction for %s", async (text) => {
    const model = fakeModel({ intent: "facts", includeExternal: false, condition: { history: { ...programme.history, min: 1 } } });
    const answer = await interpret(text, data, today, model.callModel);
    expect(answer.query).toMatchObject({ condition: programme, includeExternal: true });
    const rows = runEngine(answer.query, data, today).facts!;
    expect(rows).toHaveLength(44);
    expect(rows.filter((r) => data.talents.find((t) => t.id === r.talentId)?.isExternal)).toHaveLength(18);
  });

it("preserves explicit roster restrictions on a new question and on refinement", () => {
  const internal = { intent: "facts", condition: programme, includeExternal: false };
  expect(interpretedSchema(data, "Cine din grup apare în programele NIBIRU?").parse(internal).query.includeExternal).toBe(false);
  const current = fillQueryDefaults({ intent: "facts", includeExternal: false });
  expect(interpretedSchema(data, "Who appears in NIBIRU programmes?", current)
    .parse({ mode: "refine", condition: programme }).query.includeExternal).toBe(false);
});

it.each(["Cine se pricepe la beauty și are experiență în campanii?", "Who has both beauty content and campaign experience?"])(
  "answers Skill questions with facts even when the model defaults to ranking for %s", async (text) => {
    const skillIds = ["skl_beauty_content", "skl_campaign_credit"];
    for (const filters of [{ skillIds }, { condition: { and: skillIds.map((value) => ({ field: "skillIds", value })) } }]) {
      const model = fakeModel({ intent: "rank", ...filters });
      const { query } = await interpret(text, data, today, model.callModel);
      expect(query.intent).toBe("facts");
      expect(runEngine(query, data, today).facts?.map((row) => row.talentId).sort())
        .toEqual(["tal_alina_ceusan", "tal_carmen_grebenisan"]);
    }
  });

it.each(["Cine se pricepe la beauty pentru o campanie?", "Who has the most experience in gaming?"])(
  "keeps explicit casting and ranking requests for %s", (text) => {
    const fields = { intent: "rank", skillIds: ["skl_beauty_content"] };
    expect(interpretedSchema(data, text).parse(fields).query.intent).toBe("rank");
  });

it.each(["Now who has gaming and streaming experience?", "Acum cine are experiență în gaming și streaming?"])(
  "leaves previous credits out of a fresh experience question for %s", async (text) => {
    const model = fakeModel({ intent: "facts", skillIds: ["skl_gaming_content", "skl_streaming_content"] });
    const answer = await interpret(text, data, today, model.callModel, undefined, mira);
    expect(model.sent[0].user).toBe(text);
    expect(answer.query.condition).toBeNull();
    expect(runEngine(answer.query, data, today).facts?.map((row) => row.talentId).sort())
      .toEqual(["tal_theo_zeciu", "tal_xslayder"]);
  });

it.each(["Now who has the same experience?", "Acum cine are experiență în gaming dintre ei?"])(
  "keeps the previous history for a reference to it in %s", async (text) => {
    const model = fakeModel({ mode: "refine", skillIds: ["skl_gaming_content"] });
    const answer = await interpret(text, data, today, model.callModel, undefined, mira);
    expect(model.sent[0].user).toContain("tal_mira");
    expect(answer.query.condition).toEqual(mira.condition);
  });
