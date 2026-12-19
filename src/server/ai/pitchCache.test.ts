import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runEngine } from "../../engine/engine";
import { fakeModel } from "./fakeModel";
import { unlockHosted } from "./providerSession";
import { forRequest } from "./modelClient";
import { clearPitchCache, pitch } from "./pitch";
import { STEP_1, TODAY, cardOf, data } from "./pitchCards";

// What the Pitch cache may never do: answer one card with the Pitch of
// another, or with a Pitch written from data that is no longer there.

const store = { data, dataVersion: 1 };
const GOOD = {
  title: "Drăcea, invitat în A fost o Glumă",
  text: "Drăcea se potrivește ca invitat: are improvizația pe care o cere formatul. Ideea: un episod pe YouTube cu o provocare pentru gazde.",
};
const B = cardOf(STEP_1, 1);
const codeOf = (promise: Promise<unknown>) =>
  promise.then(
    () => "no error",
    (error: unknown) => (error as { code?: string }).code ?? String(error),
  );

beforeEach(() => clearPitchCache());
afterEach(() => { vi.unstubAllEnvs(); });

it("keeps pending and completed Pitches separate for each browser's Model Provider", async () => {
  vi.stubEnv("HOSTED_ACCESS_PASSWORD", "test access");
  const session = unlockHosted(new Request("https://app.test/"), "test access");
  if (session.error) throw new Error(session.error);
  const local = fakeModel(GOOD);
  const hosted = fakeModel({ ...GOOD, title: "Altă idee cu Drăcea" });
  const ask = (provider: "local" | "hosted") => {
    const headers = { cookie: provider === "hosted" ? session.cookie.split(";")[0] : "" };
    const model = provider === "local" ? local : hosted;
    return forRequest(new Request("https://app.test/", { headers }), () => pitch(B, store, TODAY, model.callModel));
  };
  const [first, second] = await Promise.all([ask("local"), ask("hosted")]);
  expect(first.cached).toBe(false);
  expect(second.cached).toBe(false);
  expect(second.pitch.title).not.toBe(first.pitch.title);
  expect(await ask("hosted")).toEqual({ ...second, cached: true });
  expect(await ask("local")).toEqual({ ...first, cached: true });
  expect([local.sent.length, hosted.sent.length]).toEqual([1, 1]);
});

describe("Pitch: the card must be the Engine's own", () => {
  const E = cardOf(STEP_1, 2); // Codin Maticiuc
  const OTHER = { ...GOOD, title: "Codin Maticiuc, invitat" };

  it("a card sent under the id of another is refused, and nothing is cached for that id", async () => {
    const model = fakeModel(OTHER, GOOD);
    const disguised = { ...E, opportunity: { ...E.opportunity, id: B.opportunity.id } };
    expect(await codeOf(pitch(disguised, store, TODAY, model.callModel))).toBe("invalid_request");
    expect(model.sent).toHaveLength(0);
    // The honest request for that id still gets a Pitch of its own.
    const answer = await pitch(B, store, TODAY, model.callModel);
    expect(answer.cached).toBe(false);
    expect(model.sent[0].user).toContain("- Drăcea:");
    expect(model.sent[0].user).not.toContain("- Codin Maticiuc:");
  });

  it("a card with any value the Engine did not give is refused", async () => {
    const model = fakeModel(GOOD);
    const changes: ((card: typeof B) => void)[] = [
      (card) => (card.opportunity.score = 99),
      (card) => (card.opportunity.reasons[0].points = 25),
      (card) => (card.opportunity.unknowns = [{ code: "fee_missing", params: { talentId: "tal_dracea" } }]),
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

describe("Pitch: the cache after a restore, when a Data Version comes back", () => {
  it("the same key with other data behind it is a new Pitch", async () => {
    const model = fakeModel(GOOD, { ...GOOD, title: "Drăcea, mai calm" });
    await pitch(B, store, TODAY, model.callModel);
    // The same card, Query and Data Version, but the Talent is now described otherwise.
    const calmer = data.talents.map((t) => (t.id === "tal_dracea" ? { ...t, energyLevel: "low" as const } : t));
    const after = { data: { ...data, talents: calmer }, dataVersion: 1 };
    // The card the Interface holds is no longer the Engine's; the Query run again gives the new one.
    expect(await codeOf(pitch(B, after, TODAY, model.callModel))).toBe("invalid_request");
    const card = { ...B, opportunity: runEngine(B.query, after.data, TODAY).opportunities[1] };
    expect(card.opportunity.id).toBe(B.opportunity.id);
    const answer = await pitch(card, after, TODAY, model.callModel);
    expect(answer).toMatchObject({ cached: false, pitch: { title: "Drăcea, mai calm" } });
    expect(model.sent).toHaveLength(2);
    expect(model.sent[1].user).toContain("Energie scăzută");
    // And that one is now the Pitch kept for the key.
    expect((await pitch(card, after, TODAY, model.callModel)).cached).toBe(true);
    expect(model.sent).toHaveLength(2);
  });
});
