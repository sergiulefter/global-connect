import { beforeEach, expect, it } from "vitest";
import { fakeModel } from "./fakeModel";
import { clearPitchCache, pitch } from "./pitch";
import { cardOf, data, STEP_1, TODAY } from "./pitchCards";
import { pitchFacts } from "./pitchFacts";
import { languageProblems } from "./pitchQuality";

const store = { data, dataVersion: 1 };
const body = cardOf(STEP_1);
const idea = {
  title: "Un monolog serios",
  text: "Pe YouTube, Drăcea începe un monolog serios. Bordea și Micutzu îl întrerup cu întrebări.",
};
beforeEach(clearPitchCache);

it("keeps the single guest distinct from the hosts on drafts and revisions", async () => {
  for (const language of ["ro", "en"] as const) {
    const card = { ...body, language };
    const draft = language === "ro" ? idea : { title: "Test", text: "On YouTube, Drăcea starts a monologue. The hosts interrupt." };
    const edited = { ...draft, text: draft.text + (language === "ro" ? " Drăcea râde." : " Drăcea laughs.") };
    const model = fakeModel(draft, edited);
    const first = await pitch(card, store, TODAY, model.callModel);
    await pitch({ ...card, revise: { idea: first.pitch, request: language === "ro" ? "Mai amuzant" : "Funnier" } }, store, TODAY, model.callModel);
    expect(model.sent).toHaveLength(2);
    for (const { user } of model.sent) expect(user).toContain(language === "ro" ? "dacă pronumele ar fi ambiguu" : "Avoid gendered pronouns");
  }
});

it("does not invent show hosts for a Talent Anchor", () => {
  const other = cardOf({ anchorType: "talent", anchorId: "tal_antonia", roles: ["guest"] });
  expect(pitchFacts(other, data, TODAY)).not.toContain("Când gazdele reacționează");
});

it.each([
  ["Un monolog serioasă", "serios"],
  ["Un episod amuzantă", "amuzant"],
  ["O replică absurd", "absurdă"],
  ["Finalul îi lasă pe gazde fără replică", "„le lasă pe gazde”"],
  ["Hostii finalizează gluma", "gazdele"],
  ["Un discurs dramatic dramatic", "dramatic dramatic"],
  ["Interrupții haotice", "întreruperi"],
  ["Gazdele îi aruncă constând în glume", "verb"],
])("requests a specific correction in either Romanian field for %s", (phrase, hint) => {
  for (const draft of [{ ...idea, title: phrase }, { ...idea, text: idea.text + " " + phrase + "." }]) {
    expect(languageProblems(draft, "ro").join(" ")).toContain(hint);
  }
});

it("limits the pronoun correction to the direct object in the rejected sentence", () => {
  const text = "Gazdele îi aruncă un obiect. Drăcea îi lasă pe gazde fără replică.";
  const problems = languageProblems({ ...idea, text }, "ro");
  expect(problems).toHaveLength(1);
  expect(problems[0]).toContain("„îi lasă pe gazde”");
  expect(problems[0]).toContain("„le lasă pe gazde”");
  expect(problems[0]).not.toContain("le aruncă");
});

it("corrects a first draft once and caches only the corrected Pitch", async () => {
  const model = fakeModel({ ...idea, title: "Un monolog serioasă" }, idea);
  expect((await pitch(body, store, TODAY, model.callModel)).pitch).toEqual(idea);
  expect(model.sent[1].user).toContain("serios");
  expect(await pitch(body, store, TODAY, model.callModel)).toEqual({ pitch: idea, cached: true });
  expect(model.sent).toHaveLength(2);
});

it("stops after one correction and lets the next request start clean", async () => {
  const broken = { ...idea, title: "Interrupții haotice" };
  const model = fakeModel(broken, broken, idea);
  await expect(pitch(body, store, TODAY, model.callModel)).rejects.toMatchObject({ code: "ai_invalid_output" });
  expect(model.sent).toHaveLength(2);
  expect(await pitch(body, store, TODAY, model.callModel)).toEqual({ pitch: idea, cached: false });
});

it("corrects the humour revision together and keeps the accepted first draft", async () => {
  const broken = {
    ...idea,
    text: "Pe YouTube, Drăcea încearcă să susțină un monolog serioasă pe teme absurde. Cătălin Bordea și Micutzu îi aruncă constând în glume și interrupții haotice pentru a-i strica concentrarea.",
  };
  const edited = { ...idea, text: idea.text + " La final, Drăcea le dă o notă pentru întreruperi." };
  const model = fakeModel(idea, broken, edited);
  const first = await pitch(body, store, TODAY, model.callModel);
  expect(model.sent).toHaveLength(1);
  const revise = { idea: first.pitch, request: "Mai amuzant", constraints: [] };
  const result = await pitch({ ...body, revise }, store, TODAY, model.callModel);
  expect(result.pitch).toEqual(edited);
  expect(result.constraints).toEqual([{ kind: "note", text: revise.request }]);
  expect(model.sent).toHaveLength(3);
  for (const hint of ["serios", "întreruperi", "verb"]) expect(model.sent[2].user).toContain(hint);
  expect(await pitch(body, store, TODAY, model.callModel)).toEqual({ pitch: idea, cached: true });
});

it.each([
  "Replica lui le lasă pe gazde fără cuvinte. Finalul îi surprinde pe invitați.",
  "Drăcea spune «repede, repede» și aleargă foarte foarte încet.",
  "Micutzu dă o replică absurd de bună.",
  "Încearcă o probă constând în două runde.",
  "Invitații spun o poveste serioasă. Gazdele îi întrerup cu o replică absurdă.",
  "Drăcea primește un mesaj amuzant. Micutzu îi aruncă o minge.",
  "Drăcea spune un monolog. Serioasă, Delia îl ascultă fără întreruperi.",
])("allows grammatical Romanian without a correction for %s", text => {
  expect(languageProblems({ ...idea, text }, "ro")).toEqual([]);
});

it("leaves quoted Romanian in an English Pitch alone", () => {
  expect(languageProblems({ title: "Un monolog serioasă", text: "They spot the typo. They fix it together." }, "en")).toEqual([]);
});

it("catches the same word stutter in an English draft", () => {
  const text = "They perform a dramatic dramatic reading. Drăcea laughs.";
  expect(languageProblems({ title: "The reading", text }, "en").join(" ")).toContain("dramatic dramatic");
});
