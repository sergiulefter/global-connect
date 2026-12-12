import { beforeEach, describe, expect, it } from "vitest";
import { pitchAnswerSchema, pitchBodySchema } from "../../shared/api";
import { fakeModel } from "./fakeModel";
import { AiError } from "./modelClient";
import { clearPitchCache, pitch, pitchOutputSchema } from "./pitch";
import { STEP_1, TODAY, cardOf, data } from "./pitchCards";

// Pitch without the network: the model is a list of answers. The real fast
// model is tried by hand, on cards of the real Dataset.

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

describe("Pitch: the call", () => {
  it("asks the fast model once and returns its Pitch, not cached", async () => {
    const model = fakeModel(GOOD);
    const answer = await pitch(B, store, TODAY, model.callModel);
    expect(pitchAnswerSchema.safeParse(answer).success).toBe(true);
    expect(answer).toEqual({ pitch: GOOD, cached: false });
    expect(model.sent.map((s) => s.model)).toEqual(["fast"]);
    expect(model.sent[0].user).toContain("George Tănase");
  });

  it("the body of the endpoint is the card as /api/opportunities returned it", () => {
    expect(pitchBodySchema.safeParse(B).success).toBe(true);
    expect(pitchBodySchema.safeParse({ ...B, language: "fr" }).success).toBe(false);
    expect(pitchBodySchema.safeParse({ ...B, opportunity: { ...B.opportunity, score: 101 } }).success).toBe(false);
    expect(pitchBodySchema.safeParse({ ...B, query: { anchorType: "project" } }).success).toBe(false);
    expect(pitchBodySchema.safeParse({ ...B, extra: 1 }).success).toBe(false);
  });
});

describe("Pitch: the cache", () => {
  it("the same card, Query, Data Version and language is answered from memory", async () => {
    const model = fakeModel(GOOD);
    await pitch(B, store, TODAY, model.callModel);
    expect(await pitch(structuredClone(B), store, TODAY, model.callModel)).toEqual({ pitch: GOOD, cached: true });
    expect(model.sent).toHaveLength(1);
  });

  it("another language, another Query or another Data Version is another Pitch", async () => {
    const model = fakeModel(GOOD, GOOD, GOOD, GOOD);
    await pitch(B, store, TODAY, model.callModel);
    await pitch({ ...B, language: "en" }, store, TODAY, model.callModel);
    await pitch({ ...B, query: { ...B.query, limit: 5 } }, store, TODAY, model.callModel);
    const later = await pitch({ ...B, dataVersion: 2 }, { data, dataVersion: 2 }, TODAY, model.callModel);
    expect(later.cached).toBe(false);
    expect(model.sent).toHaveLength(4);
  });

  it("two requests for one card at the same time make one model call", async () => {
    const model = fakeModel(GOOD);
    const [first, second] = await Promise.all([pitch(B, store, TODAY, model.callModel), pitch(B, store, TODAY, model.callModel)]);
    expect([first.cached, second.cached]).toEqual([false, true]);
    expect(model.sent).toHaveLength(1);
  });

  it("a failed call is not kept: the next request asks again", async () => {
    const model = fakeModel("no JSON here", "still none", GOOD);
    expect(await codeOf(pitch(B, store, TODAY, model.callModel))).toBe("ai_invalid_output");
    expect(await pitch(B, store, TODAY, model.callModel)).toEqual({ pitch: GOOD, cached: false });
  });
});

describe("Pitch: what is refused before the model is asked", () => {
  it("a dataVersion that is not the current one is invalid_request, also for a cached Pitch", async () => {
    const model = fakeModel(GOOD);
    await pitch(B, store, TODAY, model.callModel);
    expect(await codeOf(pitch(B, { data, dataVersion: 2 }, TODAY, model.callModel))).toBe("invalid_request");
    expect(await codeOf(pitch({ ...B, dataVersion: 7 }, store, TODAY, model.callModel))).toBe("invalid_request");
    expect(model.sent).toHaveLength(1);
  });

  it("a member that is no longer a Talent is not_found; an unknown id of the Query is invalid_request", async () => {
    const model = fakeModel(GOOD);
    const gone = { data: { ...data, talents: data.talents.filter((t) => t.id !== "tal_george_tanase") }, dataVersion: 1 };
    expect(await codeOf(pitch(B, gone, TODAY, model.callModel))).toBe("not_found");
    const noShow = { data: { ...data, projects: data.projects.filter((p) => p.id !== "prj_a_fost_o_gluma") }, dataVersion: 1 };
    expect(await codeOf(pitch(B, noShow, TODAY, model.callModel))).toBe("invalid_request");
    expect(model.sent).toHaveLength(0);
  });
});

describe("Pitch: what the model wrote is checked", () => {
  const retried = async (bad: object) => {
    clearPitchCache();
    const model = fakeModel(bad, GOOD);
    expect((await pitch(B, store, TODAY, model.callModel)).pitch).toEqual(GOOD);
    expect(model.sent).toHaveLength(2);
    return model.sent[1].user;
  };

  it("the lengths of ai.md: title 60, text 400, 1 to 3 next steps of 100", async () => {
    expect(await retried({ ...GOOD, title: "x".repeat(61) })).toContain("title");
    expect(await retried({ ...GOOD, text: "x".repeat(401) })).toContain("text");
    expect(await retried({ ...GOOD, nextSteps: [] })).toContain("nextSteps");
    expect(await retried({ ...GOOD, nextSteps: ["a", "b", "c", "d"] })).toContain("nextSteps");
    expect(await retried({ ...GOOD, nextSteps: ["x".repeat(101)] })).toContain("nextSteps");
    expect(await retried({ ...GOOD, note: "extra" })).toContain("note");
  });

  it("the text has 2 or 3 sentences, in Romanian and in English", async () => {
    const ro = ["George Tănase se potrivește ca invitat.", "Are improvizația cerută.", "Aduce un public nou!", "Este legat de echipă.", "Merită o discuție?"];
    const en = ["George Tănase fits as a guest.", "He has the improvisation the format needs.", "He brings a new audience!", "He is linked to the team."];
    expect(await retried({ ...GOOD, text: ro[0] })).toContain("1 sentences; write 2 or 3 sentences");
    expect(await retried({ ...GOOD, text: ro.slice(0, 4).join(" ") })).toContain("4 sentences");
    expect(await retried({ ...GOOD, text: en[0] })).toContain("1 sentences");
    expect(await retried({ ...GOOD, text: en.join(" ") })).toContain("4 sentences");
    const schema = pitchOutputSchema("", []);
    for (const text of [ro.slice(0, 2), ro.slice(0, 3), en.slice(0, 2), en.slice(0, 3)]) {
      expect(schema.safeParse({ ...GOOD, text: text.join(" ") }).success).toBe(true);
    }
  });

  it("a full stop inside a name does not end a sentence", () => {
    const title = "IONUT RUSU vs. GEORGE TANASE";
    const text = `Au lucrat împreună la ${title}. Publicul lor se suprapune puțin.`;
    expect(pitchOutputSchema("", [title]).safeParse({ ...GOOD, text }).success).toBe(true);
    // Also when the model writes the title in its own way.
    const retyped = "Au lucrat împreună la Ionuț Rusu vs. George Tănase. Publicul lor se suprapune puțin.";
    expect(pitchOutputSchema("", [title]).safeParse({ ...GOOD, text: retyped }).success).toBe(true);
  });

  it("a number that is not among the facts goes back to the model", async () => {
    expect(await retried({ ...GOOD, text: "Are 850000 de urmăritori. Are și un public fidel." })).toContain("850000");
  });

  it("a word about money goes back to the model, in either language", async () => {
    expect(await retried({ ...GOOD, nextSteps: ["Verifică dacă bugetul permite participarea"] })).toContain("bugetul");
    expect(await retried({ ...GOOD, text: "A strong fit at a fair fee. He brings a new audience." })).toContain("fee");
    expect(await retried({ ...GOOD, text: "Prețul este mic, costă puțin. Aduce un public nou." })).toContain("pretul");
    // The facts name the Risk "over budget"; the Pitch still may not.
    expect(B.opportunity.risks.map((r) => r.code)).toContain("over_budget");
    expect(await retried({ ...GOOD, text: "He fits the role. Check that he is within budget." })).toContain("budget");
  });

  it("a name is not a word about money: Costi Max stays", async () => {
    const C = cardOf(STEP_1, 1);
    const text = { ...GOOD, title: "Costi Max, invitat", text: "Costi Max se potrivește ca invitat. Are improvizația cerută." };
    const model = fakeModel(text);
    expect((await pitch(C, store, TODAY, model.callModel)).pitch.title).toBe("Costi Max, invitat");
    expect(model.sent).toHaveLength(1);
  });

  it("twice wrong is ai_invalid_output", async () => {
    const bad = { ...GOOD, text: "Costă 5000 de euro. Merită." };
    const error = await pitch(B, store, TODAY, fakeModel(bad, bad).callModel).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AiError);
    expect((error as AiError).code).toBe("ai_invalid_output");
  });
});
