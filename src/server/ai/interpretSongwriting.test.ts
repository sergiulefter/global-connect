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

it.each([
  "A cântat Irina Rimes pe Nota de plată sau a scris la piesă?",
  "A cantat Irina Rimes pe Nota de plata sau a scris la piesa?",
  "Did Irina Rimes sing on Nota de plată or write it?",
  "Cine a scris versurile piesei Rămâi?",
  "Irina Rimes a cântat și scris piesa?",
  "Cine semnează versurile piesei Rămâi?",
  "Ce piese a compus Smiley?",
  "Cine e compozitorul piesei Rămâi?",
  "Caut un artist care a scris piese pentru INNA.",
  "Irina a cântat sau a compus piesa?",
  "Who was the songwriter for Nota de plată?",
  "Who composed Nota de plată?",
  "Irina Rimes a scris sau a cântat piesa?",
  "Who co-wrote the lyrics for Rămâi?",
  "Which songs were written by Irina Rimes?",
  "Find someone who has written songs for INNA.",
  "Who has songwriting credits on Rămâi?",
])("refuses a partial performance or Skill answer to %s", async text => {
  for (const partial of [songs, skill]) {
    const model = fakeModel(partial);
    const result = interpretAnswerSchema.parse(await interpret(text, data, date, model.callModel));
    expect(result.warnings).toEqual([{ code: "out_of_scope", params: { reason: "missing_credits" } }]);
    expect(result.query.unverified).toEqual([text]);
    expect(result.query.projectFacts).toBeUndefined();
    expect(result.nearest).toEqual([]);
    expect(model.sent).toHaveLength(1);
  }
});

it.each(["Și pe care dintre ele le-a scris?", "Dar versurile?", "Și cine a compus-o?",
  "Which ones did she write?", "Did she compose it too?", "And the lyrics?", "Dar compozitorul?", "What about lyrics?"])(
  "protects a follow-up when the model repeats the song lookup for %s", async text => {
    const model = fakeModel(songs, { ...songs, mode: "refine" });
    const first = await interpret("Pe ce piese apare Irina Rimes?", data, date, model.callModel);
    expect(first.query.projectFacts).toEqual(songs.projectFacts);
    const next = await interpret(text, data, date, model.callModel, undefined, first.query);
    expect(next.warnings).toEqual([{ code: "out_of_scope", params: { reason: "missing_credits" } }]);
    expect(next.query.unverified).toEqual([text]);
    expect(first.query.projectFacts).toEqual(songs.projectFacts);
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
