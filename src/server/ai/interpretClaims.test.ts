import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { fillQueryDefaults } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret } from "./interpret";
import { unsupportedClaim } from "./interpretClaims";
import { inspectQuestion } from "./regressionArchive";
import { scoreClaim } from "./regressionClaims";
import { localRegression } from "./regressionLocal";

const data = loadDataset("data/seed");
const date = "2026-12-25";
const request = localRegression({ data, dataVersion: 11, pendingProposalCount: 0 }, date, false);
const pair = { talentId: "tal_albert_nbn", withTalentId: "tal_speak", kind: "relationship" };

async function check(n: number, text: string, response: object, calls = 1) {
  const model = fakeModel(response);
  const item = { id: "reguli-teste-" + n, text, family: "claims", reference: fillQueryDefaults({}) };
  const row = await inspectQuestion(item, (path, body) => path.endsWith("interpret")
    ? interpret(text, data, date, model.callModel) : request(path, body), 11);
  expect(model.sent).toHaveLength(calls);
  expect(scoreClaim(row, 0, data, date).pass).toBe(true);
  return row;
}

it.each([
  "Keep the first guest, replace only the second and avoid stand-up comedy.",
  "Păstrează primul invitat, schimbă doar al doilea și evită comedia de stand-up.",
  "schimbă-l pe al doilea", "Înlocuiește-o pe a doua", "Swap out the third member",
])("cannot infer a displayed group from the last Query for %s", async text => {
  const current = fillQueryDefaults({ anchorType: "project", anchorId: "prj_testul_poligraf", resultType: "groups", roles: ["guest"] });
  const model = fakeModel({ mode: "refine", condition: { not: { field: "skillIds", value: "skl_standup" } } });
  const reply = await interpret(text, data, date, model.callModel, undefined, current);
  expect(model.sent).toHaveLength(1);
  expect(reply.query.unverified).toEqual([text]);
  expect(reply.warnings).toEqual([{ code: "out_of_scope", params: { reason: "selection" } }]);
  expect(reply.nearest).toBeUndefined();
});

it.each([
  [15, "Dintre ei, cu cine a lansat după 2023?"],
  [117, "Among them, which are internal?"],
  [127, "Acum cine are experiență în gaming dintre ei?"],
  [180, "În același episod."],
  [202, "Among them, who was a guest on both Fain & Simplu and Acasă la Măruță?"],
] as const)("asks for missing context before returning a catalogue-wide answer for %s", async (n, text) => {
  const row = await check(n, text, n === 15 ? { outOfScope: "selection" } : { intent: "facts", skillIds: ["skl_gaming_content"] });
  expect(row.parsed.nearest).toEqual([]);
  row.parsed.warnings = [];
  expect(scoreClaim(row, 0, data, date).pass).toBe(false);
});

it.each(["new", "refine"])("rejects a broader list even when the model sets mode %s", async mode => {
  const current = fillQueryDefaults({ intent: "facts", condition: { history: { withTalentId: "tal_mira" } } });
  const reply = { mode, intent: "facts", includeExternal: false, condition: null };
  const model = fakeModel(reply, reply);
  const text = "Among them, which are internal?";
  const result = await interpret(text, data, date, model.callModel, undefined, current);
  expect(model.sent).toHaveLength(mode === "new" ? 1 : 2);
  expect(result.query.unverified).toEqual([text]);
  expect(result.warnings[0].params).toEqual({ reason: "clarify" });
});

it("retries an accidental reset and respects the original list", async () => {
  const current = fillQueryDefaults({ intent: "facts", skillIds: ["skl_gaming_content"] });
  const model = fakeModel({ mode: "refine", skillIds: [], includeExternal: false }, { mode: "refine", includeExternal: false });
  const narrowed = await interpret("Dintre ei, cine este intern?", data, date, model.callModel, undefined, current);
  expect(narrowed.query).toEqual({ ...current, includeExternal: false });
  expect(model.sent).toHaveLength(2);
});

it.each([
  ["De câte ori a fost Selly la un podcast necunoscut?", ["podcast necunoscut"]],
  ["How many times did Selly appear on an unnamed podcast?", []],
])("asks for the show instead of counting every episode for %s", async (text, notApplied) => {
  const projectFacts = { talentId: "tal_selly", kind: "episodes" };
  const row = await check(143, text, { projectFacts, unknownNames: [], notApplied });
  expect(row.parsed.nearest).toEqual([]);
  expect(row.parsed.query.projectFacts).toBeUndefined();
});

it.each(["În câte episoade a apărut Selly?", "Was Selly on M.C.N. Podcast?", "Suggest guests for an unknown podcast."])(
  "keeps general, named and prospective podcast searches available for %s", text => {
    expect(unsupportedClaim(text)).toBeUndefined();
  });

it.each([
  [96, "Cine merge la o campanie Solara Fest, fără Sam Nobody?"],
  [96, "Who fits a Solara Fest campaign, excluding Sam Nobody?"],
  [129, "Recomandă-mi o artistă cu care Necunoscut nu a lansat nicio piesă"],
  [130, "Cu ce artistă ar putea Unknown să scoată prima lor piesă împreună?"],
  [130, "Which female artist could record her first song with Jane Example?"],
] as const)("clarifies an unresolved brief before inference for %s", async (n, text) => {
  await check(n, text, {}, 0);
});

it.each([
  "Who fits a TikTok campaign, excluding John Example?",
  "Who fits a Summer Fest campaign, excluding Smiley?",
  "Cine merge la o campanie Summer Fest pe Instagram, fără Ana Exemplu?",
  "Cine merge la o campanie Summer Fest, fără Ana Exemplu?\nAdolescenți",
  "Who fits a Summer Fest campaign, excluding John Example, for €5000?",
])("leaves actual targeting and recognized exclusions to Interpret for %s", async text => {
  const model = fakeModel({ outOfScope: true });
  await interpret(text, data, date, model.callModel);
  expect(model.sent.length).toBeGreaterThan(0);
});

it("does not use a Talent's production history to answer which songs have no producer", async () => {
  const song = { types: ["song"], roles: ["lead", "featured"], withTalentId: "tal_delia" };
  const condition = { and: [{ history: song }, { not: { history: { roles: ["producer"] } } }] };
  await check(142, "Which songs feature Delia without a producer?", { intent: "facts", condition });
  const current = fillQueryDefaults({ intent: "facts", projectFacts: { kind: "songs", talentId: "tal_delia" } });
  const model = fakeModel({ outOfScope: true });
  const reply = await interpret("Dar fără producător?", data, date, model.callModel, undefined, current);
  expect(reply.warnings[0].params).toEqual({ reason: "producer_absence" });
});

it("does not certify a live duet from a Skill and a shared recording", async () => {
  const condition = { and: [{ field: "skillIds", value: "skl_live_singing" }, { history: { withTalentId: "tal_delia" } }] };
  await check(182, "Who sings live with Delia?", { intent: "rank", resultType: "people", anchorType: "talent", anchorId: "tal_delia", condition });
});

it.each([
  [58, "Ar putea fi Albert NBN și Speak adversari la Testul Poligraf?", { projectFacts: { ...pair, projectId: "prj_testul_poligraf" } }],
  [59, "Would Speak and Albert NBN make good opponents?", { outOfScope: "pair_history" }],
] as const)("offers a separate, evidenced connection for future opponents %s", async (n, text, response) => {
  const row = await check(n, text, response);
  const alternative = row.parsed.nearest[0];
  expect(runEngine(alternative, data, date).projectFacts?.via?.talentId).toBe("tal_selly");
  row.parsed.nearest = [];
  expect(scoreClaim(row, 0, data, date).pass).toBe(false);
});

it("keeps historical opponents separate from a shared episode and general fit", async () => {
  const question = "Au fost Albert NBN și Speak adversari la Testul Poligraf?";
  const result = await interpret(question, data, date, fakeModel({ projectFacts: pair }).callModel);
  expect(result.warnings[0].params).toEqual({ reason: "pair_history" });
  expect(result.nearest ?? []).toEqual([]);
  const row = await check(161, "se potrivesc Delia și Connect-R?", { outOfScope: "selection" });
  expect(runEngine(row.parsed.nearest[0], data, date).projectFacts?.via?.talentId).toBe("tal_sickotoy");
});

it("distinguishes a missing experience measure from popularity", async () => {
  await check(125, "Who has the most experience in gaming?", { outOfScope: "popularity" });
});

it("asks for targeting before ranking a budgeted campaign and keeps Fee warnings", async () => {
  const output = { budget: 5000, resultType: "people", unknownNames: ["Brizzo Fizz"], unknownStart: "Brizzo Fizz" };
  const row = await check(186, "Who fits a Brizzo Fizz campaign for €5000?", output);
  expect(row.answer).toBeNull();
  const target = await interpret(row.text + " On TikTok", data, date,
    fakeModel({ ...output, platforms: ["tiktok"], unknownNames: [] }).callModel);
  expect(target.query).toMatchObject({ budget: 5000, platforms: ["tiktok"], unverified: [] });
  expect(target.warnings).toEqual([{ code: "unknown_name", params: { name: "Brizzo Fizz" } }]);
  const { opportunities } = runEngine(target.query, data, date);
  expect(opportunities).toHaveLength(10);
  expect(opportunities.every(o => o.unknowns.some(u => u.code === "fee_missing"))).toBe(true);
  const model = fakeModel({ ...output, budget: null });
  const result = await interpret("Who fits a Brizzo Fizz campaign?", data, date, model.callModel);
  expect(result.warnings[0].code).toBe("unknown_start");
});

it("counts direct Projects, includes zero and never counts a solo credit as collaboration", async () => {
  const row = await check(173, "Who has at most 5 collaborations?", { intent: "facts", condition: { history: { max: 5 } } });
  const [projects, partners] = row.parsed.nearest.map(q => runEngine(q, data, date).facts!);
  expect(projects).toHaveLength(89);
  expect(partners).toHaveLength(50);
  expect(partners.filter(f => f.collaboratorCount === 0)).toHaveLength(3);
  expect(projects.filter(f => !f.credits.length)).toHaveLength(3);
  for (const f of projects) {
    expect(new Set(f.credits.map(c => c.projectId)).size).toBeLessThanOrEqual(5);
    expect(f.credits.every(c => !c.lineup && !c.appearanceOnly &&
      data.projectTalents.some(t => t.projectId === c.projectId && t.talentId !== f.talentId))).toBe(true);
  }
  await check(172, "Who has exactly 2 appearances?", { outOfScope: "campaign_brief" });
  await check(174, "Cine a participat după 2023?", { outOfScope: "campaign_brief" });
});

it.each([
  ["Pe ce piese apare Delia fără producător?", "producer_absence"],
  ["Cine a cântat live cu Delia?", "live_performance"],
  ["Ce piese a cântat Delia la Beach Please?", "live_performance"],
  ["Which songs did Delia sing live?", "live_performance"],
  ["Who worked with at least two different collaborators on that film?", "collaborator_count"],
])("does not make an unsupported claim for %s", (text, reason) => {
  expect(unsupportedClaim(text)).toBe(reason);
});

it.each([
  "Who can sing live?", "Cine poate cânta live cu Delia?", "Recommend someone to sing live with Delia.",
  "Who has sung with Delia?", "Who produced the song?", "Did they appear on the same episode?",
  "Who has at least 3 songs with other collaborators?", "Recommend exactly two people who worked with Delia.",
])("keeps answerable requests for %s", text => {
  expect(unsupportedClaim(text)).toBeUndefined();
});

it.each([
  ["Who has worked with at least two different collaborators?", { countBy: "collaborators", min: 2 }],
  ["Cine a colaborat cu cel mult cinci persoane diferite?", { countBy: "collaborators", max: 5 }],
  ["Cu câți oameni diferiți a colaborat Delia?", { withTalentId: "tal_delia" }],
] as const)("uses distinct people when asked explicitly in %s", async (text, filter) => {
  const model = fakeModel({ intent: "facts", condition: { history: { max: 5 } } });
  const reply = await interpret(text, data, date, model.callModel);
  expect(reply.warnings).toEqual([]);
  expect(reply.query.condition).toEqual({ history: { link: "direct", ...filter } });
});
