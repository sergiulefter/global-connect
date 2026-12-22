import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { fillQueryDefaults } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret, interpretedSchema } from "./interpret";

const data = loadDataset("data/seed");
const date = "2026-12-22";
const experience = { history: { skillIds: ["skl_reality_race"] } };
const platform = { field: "platforms", value: "tiktok" };
const question = "Who in our group is on TikTok and has been on an adventure reality show?";

it.each([
  question,
  "Cine din grup are TikTok și a fost într-un concurs reality de aventură?",
  "Cine din grup are TikTok si a fost intr-un concurs reality de aventura?",
])("recognizes adventure reality experience as a profile Skill for %s", async text => {
  const model = fakeModel({ intent: "facts", includeExternal: false, condition: { and: [platform, experience] } });
  const result = await interpret(text, data, date, model.callModel);
  expect(model.sent).toHaveLength(1);
  expect(result.warnings).toEqual([]);
  expect(result.query).toEqual(fillQueryDefaults({
    intent: "facts", includeExternal: false, platforms: ["tiktok"], skillIds: ["skl_reality_race"],
  }));
  const facts = runEngine(result.query, data, date).facts!;
  expect(facts.map(f => f.talentId).sort()).toEqual(["tal_alex_velea", "tal_mario_fresh"]);
  for (const fact of facts) {
    expect(fact.skillIds).toEqual(["skl_reality_race"]);
    expect(fact.credits).toEqual([]);
  }
});

it("repairs a standalone Skill while keeping platform and external eligibility", () => {
  const { query } = interpretedSchema(data, "Cine are TikTok și a fost într-un concurs reality de aventură?")
    .parse({ intent: "facts", condition: experience, platforms: ["tiktok"] });
  expect(query).toEqual(fillQueryDefaults({ intent: "facts", platforms: ["tiktok"], skillIds: ["skl_reality_race"] }));
});

it("retains separate history and all required platforms", () => {
  const credit = { history: { types: ["episode"] } };
  const schema = interpretedSchema(data, "Who has adventure reality experience and an episode credit on TikTok and Instagram?");
  const { query } = schema.parse({ intent: "facts", platforms: ["instagram"], condition: { and: [experience, credit, platform] } });
  expect(query).toMatchObject({ platforms: ["instagram"], skillIds: ["skl_reality_race"], condition: { and: [credit, platform] } });
});

it.each([
  { history: { ...experience.history, from: "2025-01-01" } },
  { history: { ...experience.history, min: 2 } },
  { history: { ...experience.history, projectId: "prj_nibiru" } },
  { history: { skillIds: ["skl_acting"] } },
  { not: experience },
  { or: [platform, experience] },
])("never substitutes a Skill for a qualified or ambiguous history test %j", condition => {
  expect(interpretedSchema(data, question).safeParse({ intent: "facts", condition }).success).toBe(false);
});

it.each(["Who has been on an adventure reality show in 2024?", "Who has a TikTok account?",
  "Who has never appeared on an adventure reality show?", "Who won an adventure reality show?"])(
  "does not infer experience from a malformed history in %s", text => {
    expect(interpretedSchema(data, text).safeParse({ intent: "facts", condition: experience }).success).toBe(false);
  });

const song = fillQueryDefaults({
  anchorType: "talent", anchorId: "tal_irina_rimes", additionalTalentIds: ["tal_the_motans"],
  resultType: "ideas", projectType: "song", ideaConstraints: [{ kind: "feature", name: "audience", exclude: true }],
});
const refusal = { outOfScope: "idea_request" };

it.each(["Mai bine un videoclip.", "Mai degrabă un videoclip muzical", "Make it a music video instead."])(
  "changes the format and keeps the full brief when the model mistakes %s for a style edit", async text => {
    const model = fakeModel(refusal);
    const result = await interpret(text, data, date, model.callModel, undefined, song);
    expect(result.warnings).toEqual([]);
    expect(result.query).toEqual({ ...song, projectType: "music_video" });
    expect(model.sent).toHaveLength(1);
  });

it.each([
  ["Mai bine o piesă.", "song"], ["A concert instead.", "live_show"], ["O serie video", "video_series"],
  ["How about a film?", "film"], ["Un episod", "episode"],
])("retains the trio for %s", (text, projectType) => {
  const trio = { ...song, projectType: null, additionalTalentIds: ["tal_the_motans", "tal_delia"], groupSize: 3 as const };
  expect(interpretedSchema(data, text, trio).parse(refusal).query).toEqual({ ...trio, projectType });
});

it.each(["Pe TikTok", "Make it funnier", "Videoclip cu INNA", "Mai bine un videoclip de 30 secunde.", "Not a music video"])(
  "does not override a style edit or silently discard modifiers in %s", text => {
    expect(interpretedSchema(data, text, song).parse(refusal)).toMatchObject({ outOfScope: true, reason: "idea_request" });
  });

it("only recovers format changes in an existing idea and respects other refusals", () => {
  expect(interpretedSchema(data, "Mai bine un videoclip.").parse(refusal).outOfScope).toBe(true);
  expect(interpretedSchema(data, "Mai bine un videoclip.", song).parse({ outOfScope: "plan" }).outOfScope).toBe(true);
});
