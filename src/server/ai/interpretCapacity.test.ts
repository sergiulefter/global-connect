import { expect, it } from "vitest";
import type { Query } from "../../shared/query";
import { runEngine } from "../../engine/engine";
import { loadDataset } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpret, interpretedSchema } from "./interpret";

const data = loadDataset("data/seed");
const date = "2026-12-22";
const pair = {
  resultType: "projects", anchorType: "talent", anchorId: "tal_theo_rose", additionalTalentIds: ["tal_smiley"],
} as const;
const trio = { ...pair, anchorId: "tal_selly", additionalTalentIds: ["tal_theo_zeciu", "tal_gami"] };
const bigBro = { resultType: "groups", anchorType: "project", anchorId: "prj_bigbro_podcast", roles: ["guest"] };

it.each([
  ["Which existing project could host Theo Rose and Smiley?", pair, 8],
  ["În ce proiect existent i-ai pune pe Selly, Theo Zeciu și Gami?", trio, 6],
] as const)("keeps the full lineup and discloses unknown capacity for %s", async (text, cast, count) => {
  const model = fakeModel({ ...cast, simultaneous: true });
  const result = await interpret(text, data, date, model.callModel);
  expect(result.warnings).toEqual([]);
  expect(result.query.simultaneous).toBe(false);
  const cards = runEngine(result.query, data, date).opportunities;
  expect(cards).toHaveLength(count);
  for (const card of cards) {
    expect(card.members.map(m => m.id).sort()).toEqual([cast.anchorId, ...cast.additionalTalentIds].sort());
    expect(card.capacityWarning).toBe("unknown");
    expect(card.assignments).toBeUndefined();
  }
});

it.each([
  "Which project could host Theo Rose and Smiley together?",
  "Which projects have documented openings for Theo Rose and Smiley?",
  "Where could Theo Rose and Smiley appear in the same episode?",
  "În ce proiect sunt locuri disponibile pentru Theo Rose și Smiley?",
  "În ce proiect pot participa Theo Rose și Smiley în același timp?",
])("requires confirmed places when explicitly requested in %s", text => {
  const { query } = interpretedSchema(data, text).parse({ ...pair, simultaneous: false });
  expect(query.simultaneous).toBe(true);
  const result = runEngine(query, data, date);
  expect(result.opportunities).toHaveLength(0);
  expect(result.capacity).toMatchObject({ kind: "projects", unknown: 8 });
});

it("preserves capacity on unrelated edits and resets it for a new subject", async () => {
  const model = fakeModel(pair, { mode: "refine", simultaneous: false }, { mode: "refine", limit: 3, simultaneous: false },
    { mode: "refine", resultType: "people", additionalTalentIds: [], simultaneous: true }, { ...trio, mode: "refine", simultaneous: true });
  const ask = (text: string, current?: Query) => interpret(text, data, date, model.callModel, undefined, current);
  const initial = await ask("Which project could Theo Rose and Smiley join?");
  const strict = await ask("Only projects with room for both.", initial.query);
  expect(strict.query).toEqual({ ...initial.query, simultaneous: true });
  const narrowed = await ask("Just three options.", strict.query);
  expect(narrowed.query).toEqual({ ...strict.query, limit: 3 });
  const relaxed = await ask("Separate episodes are fine.", narrowed.query);
  expect(relaxed.query).toEqual({ ...narrowed.query, simultaneous: false });
  const changed = await ask("Where could Selly, Theo Zeciu and Gami fit?", strict.query);
  expect(changed.query).toMatchObject({ ...trio, simultaneous: false });
});

it("never overrides a specific Role or a documented shortage", () => {
  const { query } = interpretedSchema(data, "Where could Theo Rose and Smiley join as guests?")
    .parse({ ...pair, roles: ["guest"], simultaneous: true });
  expect(query).toMatchObject({ roles: ["guest"], simultaneous: false });
  expect(runEngine(query, data, date).opportunities).toHaveLength(0);
  const exploratory = interpretedSchema(data, "Caut doi invitați pentru BigBro.").parse({ ...bigBro, simultaneous: true });
  expect(runEngine(exploratory.query, data, date).opportunities[0].capacityWarning).toBe("alternatives");
  const strict = interpretedSchema(data, "Caut doi invitați pentru BigBro, în același episod.").parse(bigBro);
  expect(runEngine(strict.query, data, date).capacity).toMatchObject({ blocked: true, missing: [{ role: "guest", count: 1 }] });
});

it.each([
  ["Find two guests for BigBro who have appeared in the same episode before.", false],
  ["Caut doi invitați care au fost în același episod, pentru BigBro.", false],
  ["Find two guests who worked together for BigBro, both in the same episode.", true],
  ["Find two guests for BigBro, not necessarily together.", false],
  ["Caut doi invitați pentru BigBro, nu neapărat împreună.", false],
])("separates past and requested participation for %s", (text, simultaneous) => {
  const { query } = interpretedSchema(data, text).parse({ ...bigBro, simultaneous: !simultaneous });
  expect(query.simultaneous).toBe(simultaneous);
});

it.each(["Include projects with unknown capacity.", "Without requiring documented openings.", "Fără filtrul de locuri disponibile."])(
  "can remove a previous requirement for confirmed openings with %s", text => {
    const strict = interpretedSchema(data, "Which projects have openings for both Theo Rose and Smiley?").parse(pair).query;
    expect(strict.simultaneous).toBe(true);
    const { query } = interpretedSchema(data, text, strict).parse({ mode: "refine", simultaneous: true });
    expect(query).toEqual({ ...strict, simultaneous: false });
  });

it.each(["În episoade diferite.", "Nu neapărat împreună.", "Not necessarily together."])(
  "retains the placement direction on a short edit: %s", text => {
    const strict = interpretedSchema(data, "Where could Theo Rose and Smiley appear together?").parse(pair).query;
    const { query } = interpretedSchema(data, text, strict).parse({
      mode: "refine", resultType: "people", additionalTalentIds: [],
    });
    expect(query).toEqual({ ...strict, simultaneous: false });
  });
