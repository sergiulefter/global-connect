import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { interpretAnswerSchema } from "../../shared/api";
import type { Query } from "../../shared/query";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret } from "./interpret";

const data = loadDataset("data/seed");
const today = "2026-12-18";
async function ask(text: string, current?: Query) {
  const model = fakeModel();
  const reply = interpretAnswerSchema.parse(await interpret(text, data, today, model.callModel, undefined, current));
  expect(model.sent).toHaveLength(0);
  expect(reply.warnings).toEqual([]);
  const answer = runEngine(reply.query, data, today);
  expect(answer.opportunities).toEqual([]);
  expect(answer.facts).toBeUndefined();
  return { ...answer.projectFacts!, query: reply.query };
}

it.each(["Ce proiecte au făcut împreună Smiley și Connect-R?", "Which projects did Smiley and Connect-R work on together?"])(
  "separates joint work from shared billing for %s", async (text) => {
    const r = await ask(text);
    expect(r.credits.map((row) => row.projectId)).toEqual(["prj_poligraf_smiley_velea_connectr", "prj_fs_292", "prj_combinatia"]);
    expect(r.lineups).toHaveLength(2);
    expect(r.via).toBeUndefined();
  });

it.each(["Pe ce piese apare Delia?", "Which songs does Delia appear on?"])("returns recordings for %s", async (text) => {
  const r = await ask(text);
  expect(r.credits).toHaveLength(5);
  expect(r.credits.map((row) => row.projectId)).toContain("prj_delia_ramai");
});

it.each(["De câte ori a fost Selly la Măruță?", "How many times has Selly been on Acasă la Măruță?"])(
  "counts distinct episodes for %s", async (text) => {
    const r = await ask(text);
    expect(r.credits.map((row) => row.projectId)).toEqual(["prj_am_215", "prj_am_5"]);
    expect(r.archive).toHaveLength(1);
  });

it.each(["Ce legătură există între MIRA și Alina Eremia?", "How are MIRA and Alina Eremia connected?"])(
  "documents each step of the indirect link for %s", async (text) => {
    const r = await ask(text);
    expect(r.credits).toEqual([]);
    expect(r.via?.talentId).toBe("tal_mario_fresh");
    expect(r.via?.credits.map((row) => row.projectId)).toEqual(["prj_mira_deziubeste_ma", "prj_alina_mario_ai_fost"]);
  });

it.each(["Care sunt toate episoadele Testul Poligraf în care a apărut Albert NBN?",
  "Which episodes of Testul Poligraf did Albert NBN appear in?"])(
  "keeps the Best Of outside the count for %s", async (text) => {
    const r = await ask(text);
    expect(r.credits).toHaveLength(3);
    expect(r.archive.map((row) => row.appearanceOnly)).toEqual(["compilation"]);
  });

it("preserves both participants when refining and resets for an independent question", async () => {
  const all = await ask("Ce proiecte au făcut Delia și The Motans?");
  const music = await ask("Doar piese", all.query);
  expect(music.credits).toHaveLength(2);
  const recent = await ask("Only after 2024", music.query);
  expect(recent.query.projectFacts).toEqual({ kind: "songs", talentId: "tal_delia", withTalentId: "tal_the_motans", from: "2025-01-01" });
  expect(recent.credits).toHaveLength(0);
  expect((await ask("Pe ce piese apare Delia?", recent.query)).credits).toHaveLength(5);
});

it.each(["Ce proiecte au făcut Smiley și Unknown Artist?", "Ce legătură există între MIRA și MIRA?",
  "Which songs feature Delia without a producer?", "De câte ori a fost Selly la un podcast necunoscut?"])(
  "does not silently drop a name or requirement for %s", async (text) => {
    const reply = await interpret(text, data, today, fakeModel().callModel);
    expect(reply.warnings[0].code).toBe("out_of_scope");
    expect(reply.query.projectFacts).toBeUndefined();
  });

it("keeps musical counts distinct from other shared work and a mutual collaborator", async () => {
  const song = await ask("De câte ori a cântat Smiley cu Connect-R?");
  expect(song.credits.map((row) => row.projectId)).toEqual(["prj_combinatia"]);
  const direct = await ask("Au colaborat MIRA și Alina Eremia?");
  expect(direct.credits).toEqual([]);
  expect(direct.via).toBeUndefined();
});

it("resolves a named programme and keeps festival appearances separate", async () => {
  const episodes = await ask("Care sunt episoadele din Testul Poligraf cu Albert NBN?");
  expect(episodes.credits).toHaveLength(3);
  const event = await ask("De câte ori a fost Delia la NIBIRU?");
  expect(event.credits.length).toBeGreaterThan(0);
  expect(event.credits.every((c) => c.lineup)).toBe(true);
});

it("does not turn a new placement request into a factual search", async () => {
  const current = (await ask("Pe ce piese apare Delia?")).query;
  const model = fakeModel({ anchorType: "talent", anchorId: "tal_inna", resultType: "projects" });
  const reply = await interpret("În ce proiecte s-ar potrivi INNA?", data, today, model.callModel, undefined, current);
  expect(reply.query).toMatchObject({ intent: "rank", resultType: "projects", anchorId: "tal_inna" });
  expect(reply.query.projectFacts).toBeUndefined();
});

it.each(["Ce legătură au MIRA și Alina Eremia?", "Prin cine se cunosc MIRA și Alina Eremia?",
  "Who connects MIRA and Alina Eremia?"])("requires direct work on both legs for %s", async (text) => {
  const answer = await ask(text);
  expect(answer.via?.talentId).toBe("tal_mario_fresh");
  expect(answer.via?.credits.map((c) => c.lineup)).toEqual([false, false]);
});

it.each(["În ce filme a apărut Selly?", "Which films did Selly act in?", "What movies has Selly appeared in?"])(
  "distinguishes cast from all film work for %s", async (question) => {
    const all = await ask("Which films did Selly work on?");
    expect(all.credits).toHaveLength(5);
    const cast = await ask(question);
    expect(cast.query.projectFacts?.castOnly).toBe(true);
    expect(cast.credits).toHaveLength(4);
    expect(cast.credits.every((c) => c.participants[0].role === "lead")).toBe(true);
    const recent = await ask("Only after 2022", cast.query);
    expect(recent.query.projectFacts?.castOnly).toBe(true);
    expect(recent.credits).toHaveLength(3);
  });
