import { describe, expect, it } from "vitest";
import type { Language } from "../../shared/api";
import { pitchOutputSchema } from "./pitch";

// The text of a Pitch has 2 or 3 sentences (ai.md). What counts as one
// sentence, where a full stop alone does not say.

const NAMES = ["George Tănase", "A fost o Glumă cu Bordea și Micutzu", "IONUT RUSU vs. GEORGE TANASE", "Dr. Oetker Show"];
/** The numbers the texts below use, so that only the sentence count can fail. */
const FACTS = "2 3 5 7";
const PITCH = { title: "George Tănase, invitat", nextSteps: ["Verifică disponibilitatea lui George Tănase"] };

/** How many sentences the check counts in a text: 2 and 3 pass, anything else is named in the problem. */
function sentences(text: string, language: Language): number {
  const result = pitchOutputSchema(FACTS, language, NAMES).safeParse({ ...PITCH, text });
  if (result.success) return -1;
  return Number(/^(\d+) sentences/.exec(result.error.issues[0].message)?.[1]);
}
const passes = (text: string, language: Language) => pitchOutputSchema(FACTS, language, NAMES).safeParse({ ...PITCH, text }).success;

describe("Pitch sentences: quotation marks", () => {
  it("a sentence that ends inside a quotation ends there", () => {
    expect(passes("George Tănase se potrivește în formatul „A fost o Glumă.” Este legat de echipă printr-un colaborator comun.", "ro")).toBe(true);
    expect(passes("He fits “A fost o Glumă.” He is linked to the team.", "en")).toBe(true);
    expect(passes('He fits "A fost o Glumă." He is linked to the team.', "en")).toBe(true);
    expect(passes("Se potrivește (are improvizație.) Este legat de echipă.", "ro")).toBe(true);
  });

  it("four sentences are four, also when one ends inside a quotation", () => {
    expect(sentences("George Tănase se potrivește. Formatul este „A fost o Glumă.” Este legat de echipă. Aduce public nou.", "ro")).toBe(4);
    expect(sentences("He fits. The format is “A fost o Glumă.” He is linked. He brings a new audience.", "en")).toBe(4);
  });
});

describe("Pitch sentences: abbreviations", () => {
  it("an abbreviation in the middle of a sentence does not end it", () => {
    expect(sentences("George Tănase fits the format because of his skills, e.g. improvisation and comedy writing.", "en")).toBe(1);
    expect(sentences("The format suits many, e.g. George Tănase and his team.", "en")).toBe(1);
    expect(sentences("Are abilități potrivite, de ex. improvizație și scriere de comedie.", "ro")).toBe(1);
    expect(sentences("Are improvizație, actorie etc. și este legat de echipă.", "ro")).toBe(1);
    expect(passes("L-a cunoscut pe dl. Popescu la un eveniment. Se potrivește bine.", "ro")).toBe(true);
    expect(passes("Are 3.5 puncte la nr. 7 din listă. Este bine.", "ro")).toBe(true);
  });

  it("'etc.' before a capital letter is the end of a sentence", () => {
    expect(passes("Are abilități de improvizație, actorie etc. Este legat de echipă.", "ro")).toBe(true);
  });
});

describe("Pitch sentences: names and numbers", () => {
  it("a full stop inside a name of Active Data does not end a sentence", () => {
    expect(passes("Au lucrat împreună la IONUT RUSU vs. GEORGE TANASE. Publicul lor se suprapune puțin.", "ro")).toBe(true);
    expect(passes("Se potrivește în Dr. Oetker Show ca invitat. Este legat de echipă?", "ro")).toBe(true);
    // Also when the model writes the title in its own way.
    expect(passes("Au lucrat împreună la Ionuț Rusu vs. George Tănase. Publicul lor se suprapune puțin.", "ro")).toBe(true);
  });

  it("a sentence may begin with a number, and may end in '…', '!' or '?'", () => {
    expect(passes("Aduce public nou. 2 segmente sunt comune cu formatul.", "ro")).toBe(true);
    expect(passes("Se potrivește… Are public nou. Este disponibil!", "ro")).toBe(true);
    expect(passes("Is he a fit? Yes! He is linked to the team.", "en")).toBe(true);
    expect(sentences("George Tănase se potrivește ca invitat", "ro")).toBe(1);
  });
});
