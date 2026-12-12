import { beforeEach, describe, expect, it } from "vitest";
import { pitchAnswerSchema, pitchBodySchema } from "../../shared/api";
import { fakeModel } from "./fakeModel";
import { AiError } from "./modelClient";
import { clearPitchCache, pitch, pitchOutputSchema } from "./pitch";
import { STEP_1, TODAY, cardOf, data } from "./pitchCards";
import { nextStepProblems, platformProblems } from "./pitchChecks";
import { ideaPlatformNames } from "./pitchPlatforms";

// Pitch without the network: the model is a list of answers. The real fast
// model is tried by hand, on cards of the real Dataset.

const store = { data, dataVersion: 1 };
const GOOD = {
  title: "Drăcea, invitat în A fost o Glumă",
  text: "Drăcea se potrivește ca invitat: are improvizația pe care o cere formatul. Ideea: un episod pe YouTube cu o provocare pentru gazde.",
  nextSteps: ["Verifică disponibilitatea lui Drăcea"],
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
    expect(model.sent[0].user).toContain("Drăcea");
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
    const gone = { data: { ...data, talents: data.talents.filter((t) => t.id !== "tal_dracea") }, dataVersion: 1 };
    expect(await codeOf(pitch(B, gone, TODAY, model.callModel))).toBe("not_found");
    const noShow = { data: { ...data, projects: data.projects.filter((p) => p.id !== "prj_a_fost_o_gluma") }, dataVersion: 1 };
    expect(await codeOf(pitch(B, noShow, TODAY, model.callModel))).toBe("invalid_request");
    expect(model.sent).toHaveLength(0);
  });
});

describe("Pitch: what the model wrote is checked", () => {
  const retried = async (bad: object, card = B, good = GOOD) => {
    clearPitchCache();
    const model = fakeModel(bad, good);
    expect((await pitch(card, store, TODAY, model.callModel)).pitch).toEqual(good);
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
    for (const text of [ro.slice(0, 2), ro.slice(0, 3)]) {
      expect(pitchOutputSchema("", "ro").safeParse({ ...GOOD, text: text.join(" ") }).success).toBe(true);
    }
    for (const text of [en.slice(0, 2), en.slice(0, 3)]) {
      expect(pitchOutputSchema("", "en").safeParse({ ...GOOD, text: text.join(" ") }).success).toBe(true);
    }
  });

  it("a number that is not among the facts goes back to the model", async () => {
    expect(await retried({ ...GOOD, text: "Are 850000 de urmăritori. Are și un public fidel." })).toContain("850000");
  });

  it("a word about money goes back to the model, in either language", async () => {
    expect(await retried({ ...GOOD, nextSteps: ["Verifică dacă bugetul permite participarea"] })).toContain("bugetul");
    expect(await retried({ ...GOOD, text: "A strong fit at a fair fee. He brings a new audience." })).toContain("fee");
    expect(await retried({ ...GOOD, text: "Prețul este mic, costă puțin. Aduce un public nou." })).toContain("pretul");
    // The facts name the Risk "over budget"; the Pitch still may not.
    const C = cardOf(STEP_1, 2);
    expect(C.opportunity.risks.map((r) => r.code)).toContain("over_budget");
    const good = { ...GOOD, nextSteps: ["Verifică disponibilitatea lui BRomania"] };
    expect(await retried({ ...good, text: "He fits the role. Check that he is within budget." }, C, good)).toContain("budget");
  });

  it("a name is not a word about money: Costi Max stays", async () => {
    const COSTI = cardOf(STEP_1, 7);
    expect(COSTI.opportunity.id).toBe("tal_costi_max");
    const text = { title: "Costi Max, invitat", text: "Costi Max se potrivește ca invitat. Ideea: un episod pe YouTube.", nextSteps: ["Sună-l pe Costi Max"] };
    const model = fakeModel(text);
    expect((await pitch(COSTI, store, TODAY, model.callModel)).pitch.title).toBe("Costi Max, invitat");
    expect(model.sent).toHaveLength(1);
  });

  it("the idea names a Platform the card allows, and no service the facts do not name", async () => {
    expect(ideaPlatformNames(B, data)).toEqual(["YouTube", "Instagram", "Live"]);
    expect(await retried({ ...GOOD, text: "Drăcea are improvizația cerută. Ideea: un episod cu o provocare pentru gazde." })).toContain("name one of: YouTube");
    expect(await retried({ ...GOOD, text: "Drăcea are improvizația cerută. Ideea: un episod pe YouTube și pe Twitch." })).toContain('"Twitch" is not in the message');
    // A Platform with a Romanian ending is still that Platform.
    const ending = fakeModel({ ...GOOD, text: "Drăcea are improvizația cerută. Ideea: un episod pentru YouTube-ul emisiunii." });
    clearPitchCache();
    expect((await pitch(B, store, TODAY, ending.callModel)).cached).toBe(false);
    expect(ending.sent).toHaveLength(1);
  });

  it("each next step names a Talent or a Project of the facts, also declined", async () => {
    expect(await retried({ ...GOOD, nextSteps: ["Verifică disponibilitatea."] })).toContain("nextSteps.0");
    expect(await retried({ ...GOOD, nextSteps: ["Sună-l pe Drăcea", "Stabilește o dată de filmare"] })).toContain("nextSteps.1");
    const card = { platforms: [], people: ["Antonia", "Tania Popa"], projects: ["Mentorii"] };
    const steps = ["Verifică interesul Antoniei", "Cere acordul Taniei Popa", "Vezi cum a mers „Mentorii”", "Suna-l pe Dracea"];
    expect(nextStepProblems({ ...GOOD, nextSteps: steps }, card).map((p) => p.index)).toEqual([3]);
    // "Antonia" is not named by a word that only begins like it.
    expect(nextStepProblems({ ...GOOD, nextSteps: ["Caută un antonim"] }, card)).toHaveLength(1);
  });

  it("a verb is not a name: Connect with the team does not name Connect-R", () => {
    const card = { platforms: [], people: ["Connect-R", "Codin Maticiuc"], projects: [] };
    const problems = (step: string) => nextStepProblems({ ...GOOD, nextSteps: [step] }, card).length;
    expect(problems("Connect with the team.")).toBe(1);
    expect(problems("– Connect with the team.")).toBe(1);
    expect(problems("Then Connect with the team.")).toBe(1);
    expect(problems("Ask the team to connect soon")).toBe(1);
    expect(problems("Ask Connect-R for a demo")).toBe(0);
    expect(problems("Cere-i lui Connect-R o piesă")).toBe(0);
    // The whole name: one word of a longer one is not enough.
    expect(problems("Sună-l pe Codin")).toBe(1);
    expect(problems("Verifică disponibilitatea lui Codin Maticiuc")).toBe(0);
  });

  it("a name is that name: Antonio is not Antonia, and a phrase in small letters is not Guess Who", () => {
    const card = { platforms: [], people: ["Antonia", "INNA", "Guess Who", "Anca Pop"], projects: ["Mentorii"] };
    const problems = (step: string) => nextStepProblems({ ...GOOD, nextSteps: [step] }, card).length;
    expect(problems("Contact Antonio.")).toBe(1);
    expect(problems("Contact Antonia.")).toBe(0);
    expect(problems("Verifică interesul Antoniei")).toBe(0);
    expect(problems("Cere acordul Ancăi Pop")).toBe(0);
    expect(problems("Ask Inna about the track")).toBe(0);
    expect(problems("Find out, guess who is free")).toBe(1);
    expect(problems("Ask Guess Who about a verse")).toBe(0);
    // A title is read the same way.
    expect(problems("Vezi ce a mers în Mentorii")).toBe(0);
    expect(problems("Vorbește cu mentorii lor")).toBe(1);
  });

  it("the verb live is not the Platform Live", () => {
    const card = { platforms: ["Live"], people: [], projects: [] };
    const given = "platforms: Live\nPlatforms the idea may name: Live";
    const problems = (text: string) => platformProblems({ ...GOOD, text }, card, given);
    expect(problems("Drăcea brings comedy to the project. They could film a sketch about how comedians live.").join()).toContain("name one of: Live");
    expect(problems("Drăcea aduce comedie. Ideea: un spectacol live cu public.").join()).toContain("name one of: Live");
    expect(problems("Drăcea aduce comedie. Ideea: o seară de stand-up pe Live.")).toEqual([]);
  });

  it("a text that begins with Live sessions is not rejected because of the title before it", () => {
    const card = { platforms: ["Instagram"], people: [], projects: [] };
    const given = "platforms: Instagram\nPlatforms the idea may name: Instagram";
    const text = "Live sessions suit Drăcea. The idea: a weekly sketch on Instagram.";
    for (const title of ["Drăcea for the series", "Drăcea for the series."]) {
      expect(platformProblems({ ...GOOD, title, text, nextSteps: ["Live test with Drăcea"] }, card, given)).toEqual([]);
    }
    // Inside a sentence it is still the Platform, which this card does not have.
    expect(platformProblems({ ...GOOD, text: "Drăcea fits. The idea: a sketch on Instagram and Live." }, card, given).join()).toContain('"Live" is not in the message');
  });

  it("a Platform is a whole word: YouTubers is not YouTube, and TV or Live must be in the facts", () => {
    const card = { platforms: ["Instagram"], people: [], projects: [] };
    const given = "- Sam Example: YouTuber\n  platforms: Instagram\nPlatforms the idea may name: Instagram";
    const problems = (text: string, on = card, facts = given) => platformProblems({ ...GOOD, text }, on, facts);
    expect(problems("They could premiere the song on Instagram.")).toEqual([]);
    expect(problems("They could premiere the song on Instagram and TV.").join()).toContain('"TV" is not in the message');
    expect(problems("Ideea: o serie pe Instagram și Live.").join()).toContain('"Live" is not in the message');
    // A live show is a format, and the article does not hide the Platform.
    expect(problems("Ideea: un spectacol live, anunțat pe Instagramul artistei.")).toEqual([]);
    // "YouTuber" in the facts does not put YouTube there; "YouTubers" in the text does not name it.
    expect(problems("Ideea: o serie pe Instagram și pe YouTube.").join()).toContain('"YouTube" is not in the message');
    const youtube = { ...card, platforms: ["YouTube"] };
    const facts = "platforms: YouTube\nPlatforms the idea may name: YouTube";
    expect(problems("They could film an episode for YouTubers.", youtube, facts).join()).toContain("name one of: YouTube");
    expect(problems("Ideea: un episod pentru YouTube-ul emisiunii.", youtube, facts)).toEqual([]);
  });

  it("twice wrong is ai_invalid_output", async () => {
    const bad = { ...GOOD, text: "Costă 5000 de euro. Merită." };
    const error = await pitch(B, store, TODAY, fakeModel(bad, bad).callModel).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AiError);
    expect((error as AiError).code).toBe("ai_invalid_output");
  });
});
