import { beforeEach, describe, expect, it } from "vitest";
import { runEngine } from "../../engine/engine";
import { fakeModel } from "./fakeModel";
import { clearPitchCache, pitch } from "./pitch";
import { STEP_1, TODAY, cardOf, data } from "./pitchCards";

// What the Pitch cache may never do: answer one card with the Pitch of
// another, or with a Pitch written from data that is no longer there.

const store = { data, dataVersion: 1 };
const GOOD = {
  title: "George Tănase, invitat în A fost o Glumă",
  text: "George Tănase se potrivește ca invitat: are improvizația pe care o cere formatul. Este legat de echipă printr-un colaborator comun.",
  nextSteps: ["Verifică disponibilitatea lui George Tănase"],
};
const B = cardOf(STEP_1);
const codeOf = (promise: Promise<unknown>) =>
  promise.then(
    () => "no error",
    (error: unknown) => (error as { code?: string }).code ?? String(error),
  );

beforeEach(() => clearPitchCache());

describe("Pitch: the card must be the Engine's own", () => {
  const C = cardOf(STEP_1, 1); // Costi Max
  const OTHER = { ...GOOD, title: "Costi Max, invitat" };

  it("a card sent under the id of another is refused, and nothing is cached for that id", async () => {
    const model = fakeModel(OTHER, GOOD);
    const disguised = { ...C, opportunity: { ...C.opportunity, id: B.opportunity.id } };
    expect(await codeOf(pitch(disguised, store, TODAY, model.callModel))).toBe("invalid_request");
    expect(model.sent).toHaveLength(0);
    // The honest request for that id still gets a Pitch of its own.
    const answer = await pitch(B, store, TODAY, model.callModel);
    expect(answer.cached).toBe(false);
    expect(model.sent[0].user).toContain("- George Tănase:");
    expect(model.sent[0].user).not.toContain("- Costi Max:");
  });

  it("a card with any value the Engine did not give is refused", async () => {
    const model = fakeModel(GOOD);
    const changes: ((card: typeof B) => void)[] = [
      (card) => (card.opportunity.score = 99),
      (card) => (card.opportunity.reasons[0].points = 25),
      (card) => (card.opportunity.risks = []),
      (card) => card.opportunity.fitsRoles.push("host"),
      (card) => (card.opportunity.id = "tal_nobody"),
    ];
    for (const change of changes) {
      const card = structuredClone(B);
      change(card);
      expect(await codeOf(pitch(card, store, TODAY, model.callModel))).toBe("invalid_request");
    }
    expect(model.sent).toHaveLength(0);
  });

  it("a card of a Query is not a card of another Query", async () => {
    const other = { ...B, query: { ...B.query, goal: "new_audience" as const } };
    expect(await codeOf(pitch(other, store, TODAY, fakeModel(GOOD).callModel))).toBe("invalid_request");
  });
});

describe("Pitch: the cache after `db:reset`, when a Data Version comes back", () => {
  it("the same key with other data behind it is a new Pitch", async () => {
    const model = fakeModel(GOOD, { ...GOOD, title: "George Tănase, mai calm" });
    await pitch(B, store, TODAY, model.callModel);
    // The same card, Query and Data Version, but the Talent is now described otherwise.
    const calmer = data.talents.map((t) => (t.id === "tal_george_tanase" ? { ...t, energyLevel: "low" as const } : t));
    const after = { data: { ...data, talents: calmer }, dataVersion: 1 };
    // The card the Interface holds is no longer the Engine's; the Query run again gives the new one.
    expect(await codeOf(pitch(B, after, TODAY, model.callModel))).toBe("invalid_request");
    const card = { ...B, opportunity: runEngine(B.query, after.data, TODAY).opportunities[0] };
    expect(card.opportunity.id).toBe(B.opportunity.id);
    const answer = await pitch(card, after, TODAY, model.callModel);
    expect(answer).toMatchObject({ cached: false, pitch: { title: "George Tănase, mai calm" } });
    expect(model.sent).toHaveLength(2);
    expect(model.sent[1].user).toContain("Energie scăzută");
    // And that one is now the Pitch kept for the key.
    expect((await pitch(card, after, TODAY, model.callModel)).cached).toBe(true);
    expect(model.sent).toHaveLength(2);
  });
});
