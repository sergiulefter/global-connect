import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { interpretAnswerSchema } from "../../shared/api";
import type { Query } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret } from "./interpret";

// The model writes the fact request; the server checks its names and the Engine reads the credits.

const data = loadDataset("data/seed");
const today = "2026-12-18";
async function ask(text: string, projectFacts: object, current?: Query) {
  const model = fakeModel({ ...(current && { mode: "refine" }), projectFacts });
  const reply = interpretAnswerSchema.parse(await interpret(text, data, today, model.callModel, undefined, current));
  expect(model.sent).toHaveLength(1);
  expect(reply.warnings).toEqual([]);
  const answer = runEngine(reply.query, data, today);
  expect(answer.opportunities).toEqual([]);
  expect(answer.facts).toBeUndefined();
  return { ...answer.projectFacts!, query: reply.query };
}

it("separates joint work from shared billing", async () => {
  const r = await ask("Ce proiecte au făcut împreună Smiley și Connect-R?", { talentId: "tal_smiley", withTalentId: "tal_connect_r", kind: "projects" });
  expect(r.credits.map((row) => row.projectId)).toEqual(["prj_poligraf_smiley_velea_connectr", "prj_fs_292", "prj_combinatia"]);
  expect(r.lineups).toHaveLength(2);
  expect(r.via).toBeUndefined();
});

it("counts distinct episodes and keeps the Best Of outside the count", async () => {
  const visits = await ask("De câte ori a fost Selly la Măruță?", { talentId: "tal_selly", kind: "episodes", projectId: "prj_acasa_la_maruta" });
  expect(visits.credits.map((row) => row.projectId)).toEqual(["prj_am_215", "prj_am_5"]);
  expect(visits.archive).toHaveLength(1);
  const albert = await ask("Care sunt episoadele din Testul Poligraf cu Albert NBN?", { talentId: "tal_albert_nbn", kind: "episodes", projectId: "prj_testul_poligraf" });
  expect(albert.credits).toHaveLength(3);
  expect(albert.archive.map((row) => row.appearanceOnly)).toEqual(["compilation"]);
});

it("documents each step of an indirect link", async () => {
  const r = await ask("Ce legătură există între MIRA și Alina Eremia?", { talentId: "tal_mira", withTalentId: "tal_alina_eremia" });
  expect(r.credits).toEqual([]);
  expect(r.via?.talentId).toBe("tal_mario_fresh");
  expect(r.via?.credits.map((row) => row.projectId)).toEqual(["prj_mira_deziubeste_ma", "prj_alina_mario_ai_fost"]);
  expect(r.via?.credits.map((c) => c.lineup)).toEqual([false, false]);
});

it("keeps both participants when only the kind or the date changes", async () => {
  const pair = { talentId: "tal_delia", withTalentId: "tal_the_motans" };
  const all = await ask("Ce proiecte au făcut Delia și The Motans?", { ...pair, kind: "projects" });
  const music = await ask("Doar piese", { ...pair, kind: "songs" }, all.query);
  expect(music.credits).toHaveLength(2);
  const recent = await ask("Only after 2024", { ...pair, kind: "songs", from: "2025-01-01" }, music.query);
  expect(recent.credits).toHaveLength(0);
});

it("keeps songs distinct from other shared work, and festivals apart", async () => {
  const song = await ask("De câte ori a cântat Smiley cu Connect-R?", { talentId: "tal_smiley", withTalentId: "tal_connect_r", kind: "songs" });
  expect(song.credits.map((row) => row.projectId)).toEqual(["prj_combinatia"]);
  const event = await ask("De câte ori a fost Delia la NIBIRU?", { talentId: "tal_delia", kind: "projects", projectId: "prj_nibiru" });
  expect(event.credits.length).toBeGreaterThan(0);
  expect(event.credits.every((c) => c.lineup)).toBe(true);
});

it("distinguishes cast from all film work", async () => {
  expect((await ask("Which films did Selly work on?", { talentId: "tal_selly", kind: "films" })).credits).toHaveLength(5);
  const cast = await ask("În ce filme a apărut Selly?", { talentId: "tal_selly", kind: "films", castOnly: true });
  expect(cast.credits).toHaveLength(4);
  expect(cast.credits.every((c) => c.participants[0].role === "lead")).toBe(true);
});

it("a fact request that leaves out a named Talent goes back to the model", async () => {
  const facts = { talentId: "tal_smiley", kind: "projects" };
  const model = fakeModel({ projectFacts: facts }, { projectFacts: facts });
  const reply = await interpret("Ce proiecte au făcut Smiley și Connect-R?", data, today, model.callModel);
  expect(model.sent[1].user).toContain("tal_connect_r is named in the question");
  expect(reply.warnings[0].params).toEqual({ reason: "clarify" });
});

it("does not turn a new placement request into a factual search", async () => {
  const current = (await ask("Pe ce piese apare Delia?", { talentId: "tal_delia", kind: "songs" })).query;
  const model = fakeModel({ mode: "new", anchorType: "talent", anchorId: "tal_inna", resultType: "projects" });
  const reply = await interpret("În ce proiecte s-ar potrivi INNA?", data, today, model.callModel, undefined, current);
  expect(reply.query).toMatchObject({ intent: "rank", resultType: "projects", anchorId: "tal_inna" });
  expect(reply.query.projectFacts).toBeUndefined();
});

it("keeps a separately written historical window and rejects incompatible filters", async () => {
  const projectFacts = { talentId: "tal_delia", kind: "songs" };
  const window = { from: "2024-01-01", to: "2024-12-31" };
  const question = "Ce piese are Delia din 2024?";
  const model = fakeModel({ projectFacts, condition: { history: window } });
  const reply = await interpret(question, data, today, model.callModel);
  expect(reply.query.projectFacts).toEqual({ ...projectFacts, ...window });
  expect(runEngine(reply.query, data, today).projectFacts?.credits).toHaveLength(1);
  for (const condition of [{ not: { history: window } }, { history: { ...window, roles: ["guest"] } },
    { history: { from: "2020-01-01" } }]) {
    const bad = { projectFacts: { ...projectFacts, ...window }, condition };
    const refusal = await interpret(question, data, today, fakeModel(bad, bad).callModel);
    expect(refusal.query.unverified).toEqual([question]);
  }
});

it("does not lose a partner on refinement or import one into a fresh question", async () => {
  const pair = { talentId: "tal_smiley", withTalentId: "tal_alex_velea" };
  const { query } = await ask("Ce au făcut Smiley și Alex Velea?", { ...pair, kind: "relationship" });
  const refine = fakeModel(
    { mode: "refine", projectFacts: { talentId: pair.talentId, kind: "songs" } },
    { mode: "refine", projectFacts: { ...pair, kind: "songs" } });
  const songs = await interpret("Acum doar piesele", data, today, refine.callModel, undefined, query);
  expect(songs.query.projectFacts).toEqual({ ...pair, kind: "songs" });
  expect(refine.sent).toHaveLength(2);
  const delia = { talentId: "tal_delia", kind: "songs" };
  const fresh = fakeModel(
    { mode: "new", projectFacts: { ...delia, withTalentId: pair.talentId } },
    { mode: "new", projectFacts: delia });
  const next = await interpret("Ce piese are Delia?", data, today, fresh.callModel, undefined, query);
  expect(fresh.sent).toHaveLength(2);
  expect(next.query.projectFacts).toEqual(delia);
});

it("normalizes dated relationship questions after combining the two date sources", async () => {
  const pair = { talentId: "tal_smiley", withTalentId: "tal_alex_velea" };
  const window = { from: "2024-01-01", to: "2024-12-31" };
  const split = { projectFacts: { ...pair, kind: "relationship" }, condition: { history: window } };
  const model = fakeModel(split, split);
  const reply = await interpret("Ce au făcut Smiley și Alex Velea împreună în 2024?", data, today, model.callModel);
  expect(reply.query.projectFacts).toEqual({ ...pair, ...window, kind: "projects" });
  expect(model.sent).toHaveLength(1);
});

it.each(["În ce filme a jucat Micutzu?", "In ce filme a aparut Micutzu?", "Which films did Micutzu act in?",
  "Which movies has Micutzu appeared in?"])("keeps directors out of the cast for %s", async text => {
  const result = await ask(text, { talentId: "tal_micutzu", kind: "films" });
  expect(result.query.projectFacts?.castOnly).toBe(true);
  expect(result.credits).toHaveLength(4);
  expect(result.credits.map(c => c.projectId)).not.toContain("prj_teambuilding_2022");
  expect(result.credits.map(c => c.projectId)).toContain("prj_5gang_un_altfel_de_craciun");
  expect(result.credits.every(c => c.participants.every(p => ["lead", "featured", "guest"].includes(p.role)))).toBe(true);
});

it("retains casting across date edits and clears it on a request for any role", async () => {
  const facts = { talentId: "tal_micutzu", kind: "films" };
  const cast = await ask("În ce filme a jucat Micutzu?", { ...facts, kind: "projects" });
  expect(cast.query.projectFacts).toEqual({ ...facts, castOnly: true });
  const window = { from: "2020-01-01" };
  const recent = await ask("Only since 2020", { ...facts, ...window }, cast.query);
  expect(recent.query.projectFacts).toEqual({ ...facts, ...window, castOnly: true });
  const all = await ask("În orice rol", { ...facts, ...window, castOnly: true }, recent.query);
  expect(recent.credits).toHaveLength(3);
  expect(all.query.projectFacts).toEqual({ ...facts, ...window });
  expect(all.credits).toHaveLength(4);
  expect(all.credits.map(c => c.projectId)).not.toContain("prj_5gang_un_altfel_de_craciun");
  expect(all.credits.find(c => c.projectId === "prj_teambuilding_2022")?.participants[0].role).toBe("director");
});

it("keeps shared film lists cast-only for both participants", async () => {
  const result = await ask("În ce filme au jucat Selly și Micutzu?", {
    talentId: "tal_selly", withTalentId: "tal_micutzu", kind: "films",
  });
  expect(result.query.projectFacts).toEqual({ talentId: "tal_selly", withTalentId: "tal_micutzu", kind: "films", castOnly: true });
  expect(result.credits.map(c => c.projectId)).toContain("prj_5gang_un_altfel_de_craciun");
  expect(result.credits.every(c => c.participants.every(p => ["lead", "featured", "guest"].includes(p.role)))).toBe(true);
});
