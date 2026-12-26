import { beforeEach, expect, it } from "vitest";
import { fakeModel } from "./fakeModel";
import { clearPitchCache, pitch, pitchOutputSchema } from "./pitch";
import { cardOf, data, STEP_1, TODAY } from "./pitchCards";
import { anotherDirection, historyDirection } from "./pitchDirection";
import { pitchFacts } from "./pitchFacts";
import { agreementProblem } from "./pitchQuality";
import { l6Cases } from "./evaluationL6Cases";

const store = { data, dataVersion: 1 };
const body = cardOf(STEP_1);
const idea = { title: "Întrebarea lipsă", text: "Drăcea ascunde o întrebare într-un plic pe YouTube. Gazdele ghicesc întrebarea după răspunsul invitatului." };
const fresh = { title: "Telefonul mut", text: "Pe YouTube, Drăcea mimează o convorbire. Gazdele completează replicile până când sună telefonul." };
beforeEach(clearPitchCache);

it.each([
  "Cei doi reiau refrenul piesei lor de succes.", "They reinterpret each other’s hits.",
  "Fanii lor decid cine începe.", "Cântă hiturile lor pe scenă.", "Pornesc de la succesul piesei.",
  "Their biggest hits open the show.", "They already have millions of followers.", "The song went viral.",
  "They bring their international festival following.", "Her fans pick the ending.",
  "Au deja o bază uriașă de fani.", "The song topped the charts.", "Concertul va deveni viral.",
])("retries popularity claims on ordinary cards before caching the result: %s", async (claim) => {
  const model = fakeModel({ ...idea, text: idea.text + " " + claim }, fresh);
  expect((await pitch(body, store, TODAY, model.callModel)).pitch).toEqual(fresh);
  expect(model.sent[1].user).toContain("popularity");
  expect(await pitch(body, store, TODAY, model.callModel)).toEqual({ pitch: fresh, cached: true });
});

it.each(["Hiturile lor", "Their chart-topping single", "Fanii lui Smiley"])("checks title claims too: %s", (title) => {
  expect(pitchOutputSchema("", "ro").safeParse({ ...idea, title }).success).toBe(false);
});

it.each(["Publicul alege ultima replică.", "Se întorc în studioul de pe stradă.", "Fanii aleg finalul.",
  "They hit the first note.", "They play the following verse.", "The audience votes on the ending."])(
  "allows a proposed action: %s", (line) => {
    expect(pitchOutputSchema("", "ro").safeParse({ ...idea, text: idea.text + " " + line }).success).toBe(true);
  });

it("retries Romanian prose for an English card while keeping Romanian names and titles", async () => {
  const english = { title: "The missing note", text: "On YouTube, Drăcea sings a line from «Pe drum și prin pădure». The hosts guess the missing note." };
  const model = fakeModel({ ...idea, text: "Această piesă pentru YouTube este despre o umbră. Drăcea cântă și bate ritmul." }, english);
  expect((await pitch({ ...body, language: "en" }, store, TODAY, model.callModel)).pitch).toEqual(english);
  expect(model.sent[1].user).toContain("in English");
});

it.each(["Lasă muzica să răsoace.", "Ei cântă acompaniamantul.", "Un vers de meio-tempo.", "Pe pe YouTube începe jocul.", "Intră în studio-ul gol.", "Apare pe escenario.", "Găsesc un hartă.", "Se aude un înregistrare.", "Apare o mesaj.", "Descoperirea unei mesaje ascunse.", "Cei doi reinterpretăază piesa."])(
  "returns a Romanian slip for correction: %s", async (line) => {
    const model = fakeModel({ ...idea, text: line + " " + idea.text }, fresh);
    expect((await pitch(body, store, TODAY, model.callModel)).pitch).toEqual(fresh);
    expect(model.sent).toHaveLength(2);
  });

it.each(["Semnul este greșitșit.", "The sound is repeatingting."])(
  "asks for a correction when a word has a duplicated ending: %s", async (line) => {
    const model = fakeModel({ ...idea, text: idea.text + " " + line }, fresh);
    expect((await pitch(body, store, TODAY, model.callModel)).pitch).toEqual(fresh);
    expect(model.sent[1].user).toContain("repeated ending");
  });

it.each(["Altă idee", "Another idea"])("rejects a recycled title or lightly edited text for %s", async (request) => {
  for (const draft of [{ ...fresh, title: "Întrebarea lipsă!" }, { ...fresh, text: idea.text.replace("plic", "sertar") }]) {
    const model = fakeModel(draft, fresh);
    const answer = await pitch({ ...body, revise: { idea, request } }, store, TODAY, model.callModel);
    expect(answer.pitch).toEqual(fresh);
    expect(model.sent[1].user).toContain("Change both");
  }
});

it.each(["Pe TikTok", "Nu vreau altă idee, doar pe TikTok", "Keep it on TikTok, not another idea"])(
  "allows a targeted edit to keep the title and premise for %s", async (request) => {
    const edited = { ...idea, text: idea.text.replace("YouTube", "TikTok") };
    const model = fakeModel(edited);
    const answer = await pitch({ ...body, revise: { idea, request } }, store, TODAY, model.callModel);
    expect(answer.pitch).toEqual(edited);
  });

it.each(["Fără dialog.", "No dialogue."])("retries a copied silent scene for %s", async request => {
  const visual = { ...idea, text: idea.text.replace("Gazdele ghicesc întrebarea după răspunsul invitatului.",
    "Drăcea ridică plicul și descoperă că gazdele i-au lipit întrebarea pe frunte.") };
  const model = fakeModel({ ...idea, text: idea.text.replaceAll("ă", "a") }, visual);
  const answer = await pitch({ ...body, revise: { idea, request } }, store, TODAY, model.callModel);
  expect(answer.pitch).toEqual(visual);
  expect(model.sent[1].user).toContain("copied the previous text");
  expect(model.sent[0].user).toContain("Keep any comic reaction");
});

it("allows a title-only revision to preserve every word of the body", async () => {
  const renamed = { ...idea, title: "Plicul" };
  const model = fakeModel(renamed);
  const answer = await pitch({ ...body, revise: { idea, request: "Schimbă doar titlul" } }, store, TODAY, model.callModel);
  expect(answer.pitch).toEqual(renamed);
});

it.each(["cu tot lumea", "reclamează", "o față îmbrușcată", "cu farsă în mână", "pe un ecrane", "pe o malta de nisip", "unui stâncă"])(
  "rejects malformed Romanian in %s", phrase => {
    expect(pitchOutputSchema("", "ro").safeParse({ ...idea, text: idea.text + " Apare " + phrase + "." }).success).toBe(false);
  });

it("checks Romanian agreement only with a documented subject", () => {
  const text = "Selly răspunde serioasă la telefon.";
  expect(agreementProblem(text, "Selly", "male")).toContain("Selly");
  expect(agreementProblem(text, "Selly", null)).toBeUndefined();
  expect(agreementProblem("Bie Adam răspunde serioasă.", "Bie Adam", "female")).toBeUndefined();
  expect(agreementProblem("Selly o sună pe Delia. Ea pare serioasă.", "Selly", "male")).toBeUndefined();
});

it("never caches a claim that fails both attempts", async () => {
  const bad = { ...idea, title: "Hiturile lor" };
  const model = fakeModel(bad, bad, fresh);
  await expect(pitch(body, store, TODAY, model.callModel)).rejects.toMatchObject({ code: "ai_invalid_output" });
  expect(await pitch(body, store, TODAY, model.callModel)).toEqual({ pitch: fresh, cached: false });
});

it("gives a joint performance and a broader search different starting points without overriding a requested format", () => {
  const [strict, broad] = l6Cases;
  if (strict.kind !== "strict" || broad.kind !== "worked") throw Error();
  const inputs = [strict.query, broad.query, { ...broad.query, projectType: "song" as const }];
  const [music, story, explicit] = inputs.map((q) => pitchFacts(cardOf(q), data, TODAY));
  const cue = (s: string) => s.split("\n").find((line) => line.startsWith("Pornește de la"));
  expect(music).toContain("a doua voce");
  expect(story).toContain("o poveste");
  expect(cue(music)).not.toEqual(cue(story));
  expect(explicit).toContain("Pitch the song itself");
  expect(cue(explicit)).toBeUndefined();
  const revised = { ...cardOf(strict.query), revise: { idea, request: "Altă idee" } };
  expect(cue(pitchFacts(revised, data, TODAY))).toBeUndefined();
});

it("keeps creative guidance stable across requests and varies it for independent pairs", () => {
  const cases = l6Cases.filter(item => item.kind === "strict" || item.kind === "worked");
  const cues = cases.map((item) => {
    if (item.kind === "pause") throw Error();
    const card = cardOf(item.query);
    const musical = item.kind === "strict";
    const first = historyDirection(card, musical, TODAY);
    expect(historyDirection(card, musical, TODAY)).toEqual(first);
    expect(historyDirection({ ...card, query: { ...card.query, ideaConstraints: [
      { kind: "note", text: "On the moon" },
    ] } }, true)).toEqual([]);
    return first[1];
  });
  expect(new Set(cues).size).toBe(cues.length);
});

it("varies the starting point between revisions while keeping the same Opportunity", () => {
  expect(anotherDirection(body, idea)).not.toEqual(anotherDirection(body, fresh));
  const guidance = anotherDirection(body, idea);
  expect(anotherDirection(body, idea)).toEqual(guidance);
  const repeated = { ...idea, text: guidance };
  expect(anotherDirection(body, repeated)).not.toEqual(guidance);
});

it("retries a Pitch that returns prior guests to a series even when they appeared separately", async () => {
  const card = cardOf({ anchorType: "talent", anchorId: "tal_albert_nbn", projectType: "video_series",
    condition: { field: "talentId", value: "tal_speak" } });
  const retry = { title: "Rime pe loc", text: "Pe YouTube, Speak ascunde un obiect într-o cutie. Albert NBN ghicește obiectul din rimele lui Speak." };
  const model = fakeModel({ title: "Pe loc", text: "Într-un episod din Testul Poligraf, Speak pune întrebări. Albert NBN răspunde în rime." }, retry);
  expect((await pitch(card, store, TODAY, model.callModel)).pitch).toEqual(retry);
  expect(model.sent[0].user).not.toContain('- "Testul Poligraf"');
  expect(model.sent[1].user).toContain("cannot return");
});

it.each([
  ["Pentru un videoclip pe YouTube, cei doi cântă pe rând. Refrenul revine la final.", "song itself"],
  ["They record a song for a YouTube video. They trade verses until the last chorus.", "song itself"],
  ["They complete a song started years ago. Both sing the chorus on YouTube.", "earlier recording"],
  ["Cei doi termină o piesă începută cu ani în urmă. Refrenul apare pe YouTube.", "earlier recording"],
])("retries ordinary ranked song cards for %s", async (text, hint) => {
  const card = cardOf({ anchorType: "talent", anchorId: "tal_smiley", projectType: "song", talentTypes: ["singer"],
    condition: { field: "gender", value: "female" }, pairHistory: [{ kind: "performance", mode: "never_worked" }] });
  const corrected = { title: "Ultimul apel", text: "Smiley cântă despre un apel pierdut. Alina Eremia face din tonul de apel ritmul refrenului piesei de pe YouTube." };
  const model = fakeModel({ title: "Prima strofă", text }, corrected);
  expect((await pitch(card, store, TODAY, model.callModel)).pitch).toEqual(corrected);
  expect(model.sent[1].user).toContain(hint);
});

it("varies the fictional premise across song partners and preserves the story on revision", () => {
  const song = cardOf({ anchorType: "talent", anchorId: "tal_smiley", projectType: "song",
    pairHistory: [{ kind: "performance", mode: "never_worked" }] });
  const cue = (input: typeof song) => pitchFacts(input, data, TODAY).split("\n").find((s) => s.startsWith("Povestea din versuri"));
  expect(cue(song)).toBeDefined();
  expect(cue(cardOf(song.query, 1))).not.toEqual(cue(song));
  expect(cue({ ...song, revise: { idea, request: "Doar pe YouTube" } })).toBeUndefined();
});

it.each(["The award-winning duo", "Celebrele lor piese", "The a studio", "Piese pe de lataie"])(
  "rejects a malformed title or invented accolade %s", (title) => {
    expect(pitchOutputSchema("", "ro").safeParse({ ...idea, title }).success).toBe(false);
  });

it("recognizes a rearranged idea even after changing the title and breaking trigrams", async () => {
  const { repeatsIdea } = await import("./pitchQuality");
  const a = { title: "Lighthouse", text: "Smiley plays music inside a lighthouse. Antonia carries a lantern across the harbour." };
  const b = { title: "Harbour", text: "Across the harbour Antonia carries music. Inside a lighthouse Smiley plays with a lantern." };
  expect(repeatsIdea(a, b)).toBe(true);
  expect(repeatsIdea(a, fresh)).toBe(false);
});
