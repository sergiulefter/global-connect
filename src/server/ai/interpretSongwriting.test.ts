import { expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { interpretAnswerSchema } from "../../shared/api";
import { fillQueryDefaults } from "../../shared/query";
import { asksForWritingCredits } from "../../shared/songwriting";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret } from "./interpret";

const data = loadDataset("data/seed");
const date = "2026-12-24";
const songs = { projectFacts: { kind: "songs", talentId: "tal_irina_rimes", projectId: "prj_the_motans_nota_de_plata" } };
const skill = { intent: "facts", skillIds: ["skl_songwriting"] };

const recording = { kind: "recording", projectId: songs.projectFacts.projectId, talentId: "tal_irina_rimes" } as const;

it.each([
  "A cântat Irina Rimes pe Nota de plată sau a scris la piesă?",
  "A cantat Irina Rimes pe Nota de plata sau a scris la piesa?",
  "Did Irina Rimes sing on Nota de plată or write it?",
])("recovers both roles even from a Skill, partial lookup or refusal for %s", async text => {
  for (const partial of [songs, skill, { outOfScope: "missing_credits" }, { projectFacts: recording }]) {
    const model = fakeModel(partial);
    const result = interpretAnswerSchema.parse(await interpret(text, data, date, model.callModel));
    expect(result.warnings).toEqual([]);
    expect(result.query.unverified).toEqual([]);
    expect(result.query.projectFacts).toEqual(recording);
    expect(model.sent).toHaveLength(1);
  }
});

it.each([
  "Cine a scris versurile piesei Rămâi?", "Cine semnează versurile piesei Rămâi?",
  "Cine e compozitorul piesei Rămâi?", "Who was the songwriter for Rămâi?",
  "Who composed Rămâi?", "Who co-wrote the lyrics for Rămâi?", "Who has songwriting credits on Rămâi?",
])("grounds the recording without inventing a subject for %s", async text => {
  const result = await interpret(text, data, date, fakeModel(songs).callModel);
  expect(result.query.projectFacts).toEqual({ kind: "recording", projectId: "prj_delia_ramai" });
});

it.each([
  "Irina Rimes a cântat și scris piesa?", "Ce piese a compus Smiley?",
  "Caut un artist care a scris piese pentru INNA.", "Irina a cântat sau a compus piesa?",
  "Irina Rimes a scris sau a cântat piesa?", "Which songs were written by Irina Rimes?",
  "Find someone who has written songs for INNA.", "Who composed Nota de plată and Rămâi?",
  "Who wrote Up In The Air?", "Who wrote the lyrics for Unknown Title?", "Did Irina Rimes write Nota de plată in 2024?",
  "Cine a scris și a regizat Rămâi?", "Who composed Nota de plată and directed its video?",
])("refuses an ungrounded or incomplete lookup for %s", async text => {
  for (const partial of [songs, skill, { projectFacts: recording }]) {
    const result = await interpret(text, data, date, fakeModel(partial).callModel);
    expect(result.warnings).toEqual([{ code: "out_of_scope", params: { reason: "missing_credits" } }]);
    expect(result.query.unverified).toEqual([text]);
    expect(result.query.projectFacts).toBeUndefined();
  }
});

it.each(["Dar versurile?", "Și cine a compus-o?", "And the lyrics?", "Dar compozitorul?", "What about lyrics?"])(
  "resolves %s only after a single recording", async text => {
    for (const prior of [{ projectFacts: recording }, { condition: { history: { projectId: recording.projectId } } }]) {
      const current = fillQueryDefaults({ intent: "facts", ...prior });
      const next = await interpret(text, data, date, fakeModel(songs).callModel, undefined, current);
      expect(next.query.projectFacts).toEqual({ kind: "recording", projectId: recording.projectId });
    }
    const list = fillQueryDefaults({ intent: "facts", projectFacts: { kind: "songs", talentId: recording.talentId } });
    const answer = await interpret(text, data, date, fakeModel(songs).callModel, undefined, list);
    expect(answer.query.unverified).toEqual([text]);
  });

it("preserves the subject of a pronoun without taking an invented subject from the model", async () => {
  const current = fillQueryDefaults({ intent: "facts", projectFacts: recording });
  const result = await interpret("Did she compose it too?", data, date, fakeModel(skill).callModel, undefined, current);
  expect(result.query.projectFacts).toEqual(recording);
});

it.each(["Cine are în profil competența „Compoziție”?", "Who has the songwriting skill?",
  "Who can write songs?", "Find a songwriter for a new single.", "Arată-mi compozitorii cu experiență.",
  "Songwriter", "Cine poate scrie versurile?", "Cine se pricepe la scris versuri?", "Who could compose a new song for INNA?"])(
  "allows a profile or prospective Skill request for %s", async text => {
    const result = await interpret(text, data, date, fakeModel(skill).callModel);
    expect(result.warnings).toEqual([]);
    expect(result.query).toEqual(fillQueryDefaults({ intent: "facts", skillIds: ["skl_songwriting"] }));
    const facts = runEngine(result.query, data, date).facts!;
    expect(facts.length).toBeGreaterThan(0);
    expect(facts.every(f => f.skillIds.includes("skl_songwriting"))).toBe(true);
  });

it.each(["Did Irina Rimes sing on Nota de plată?", "Cine a produs piesa Rămâi?",
  "Who directed the music video?", "Who wrote the script for the music video?", "Who was in a band composed of two artists?",
  "Cine a cântat cu Irina Rimes?", "Cine a făcut parte din trupa compusă din doi membri?"])(
  "distinguishes other roles and unrelated uses of composition in %s", text => {
    expect(asksForWritingCredits(text)).toBe(false);
  });

it("preserves a refusal to generate lyrics", async () => {
  const model = fakeModel({ outOfScope: true });
  const result = await interpret("Write the lyrics for a new song", data, date, model.callModel);
  expect(result.warnings).toEqual([{ code: "out_of_scope", params: {} }]);
});

it.each(["Cine a produs piesa Rămâi?", "Who produced the song Rămâi?",
  "Cine a regizat Rămâi și cine a produs piesa?", "Who directed Rămâi and who produced the song?"])(
  "keeps audio and direction separate from writing in %s", async text => {
    const both = /regizat|directed/.test(text);
    for (const partial of [{ projectFacts: recording }, { outOfScope: "missing_credits" }]) {
      const result = await interpret(text, data, date, fakeModel(partial).callModel);
      expect(result.query.condition).toEqual({ history: { projectId: "prj_delia_ramai",
        roles: both ? ["director", "producer"] : ["producer"] } });
      expect(result.query.projectFacts).toBeUndefined();
    }
  });

it("still refuses video production and never supplies audio credits instead", async () => {
  const result = await interpret("Cine a produs videoclipul pentru Rămâi?", data, date, fakeModel({ outOfScope: "missing_credits" }).callModel);
  expect(result.warnings[0].params).toEqual({ reason: "missing_credits" });
});
