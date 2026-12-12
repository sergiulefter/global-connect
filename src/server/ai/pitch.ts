import { isDeepStrictEqual } from "node:util";
import { runEngine } from "../../engine/engine";
import type { ActiveData } from "../../shared/activeData";
import { pitchSchema, type Language, type Pitch, type PitchAnswer, type PitchBody } from "../../shared/api";
import type { Opportunity } from "../../shared/opportunity";
import { findUnknownQueryIds } from "../../shared/query";
import type { callModel } from "./modelClient";
import { PitchRefusal, pitchFacts } from "./pitchFacts";
import { PITCH_INSTRUCTIONS } from "./pitchPrompt";

// Job 3, Pitch (docs/01-architecture/ai.md): one Opportunity in, a title, a
// short text and next steps out. The only model text the Interface shows,
// so what the prompt forbids is also checked here where it can be.

/** Every number of a text, as its digits: "12.500" and "12 500" both give 12 and 500. */
const numbersOf = (text: string): string[] => text.match(/\d+/g) ?? [];

/** Words about money, Romanian and English, without diacritics. Whole words: "cost" is not in "Costi". */
const MONEY_WORDS =
  /(?<![\p{L}\p{N}])(buget\p{L}*|onorari\p{L}*|tarif\p{L}*|cost|costul|costuri\p{L}*|costa|pret|pretul|preturi\p{L}*|bani|banii|euro|lei|fee|fees|budget\p{L}*|price\p{L}*|costs|money|payment\p{L}*)(?![\p{L}\p{N}])/giu;
const moneyWordsOf = (text: string): string[] =>
  (text.normalize("NFD").replace(/\p{M}/gu, "").match(MONEY_WORDS) ?? []).map((word) => word.toLowerCase());

/** Abbreviations that are never the end of a sentence, so their full stop is not one either. */
const ABBREVIATIONS = /(?<![\p{L}\p{N}])(vs|feat|ft|nr|dl|dna|dr|mr|mrs|ms|e\.g|i\.e|de ex)\./giu;

/**
 * How many sentences a text has, as `Intl.Segmenter` cuts it: a closing
 * quotation mark after the full stop still ends the sentence, and a full
 * stop followed by a small letter ("etc. și") does not. What the segmenter
 * cannot know is taken out first. A name is one word, whatever is in it:
 * "IONUT RUSU vs. GEORGE TANASE" does not end a sentence in the middle. A
 * number is one capital letter, so that a sentence may begin with one.
 */
function sentenceCount(text: string, names: string[], language: Language): number {
  let plain = text;
  for (const name of [...names].sort((a, b) => b.length - a.length)) plain = plain.replaceAll(name, "Name");
  plain = plain.replace(ABBREVIATIONS, "$1").replaceAll("\u2026", ".").replace(/\d+/g, "N");
  const parts = new Intl.Segmenter(language, { granularity: "sentence" }).segment(plain);
  return [...parts].filter((part) => /[\p{L}\p{N}]/u.test(part.segment)).length;
}

/**
 * The schema the model client validates with: the lengths of ai.md, 2 or 3
 * sentences, no number that the facts do not contain, and no word about
 * money. An answer that breaks one goes back to the model once.
 *
 * @param language The language of the Pitch, for the sentence count.
 * @param names Names that may hold a full stop: the Talents, Projects and Brands of Active Data.
 */
export function pitchOutputSchema(facts: string, language: Language, names: string[] = []) {
  const givenNumbers = new Set(numbersOf(facts));
  return pitchSchema.superRefine((pitch, ctx) => {
    const sentences = sentenceCount(pitch.text, names, language);
    if (sentences < 2 || sentences > 3) {
      ctx.addIssue({ code: "custom", path: ["text"], message: `${sentences} sentences; write 2 or 3 sentences` });
    }
    const written = [pitch.title, pitch.text, ...pitch.nextSteps].join(" ");
    const numbers = [...new Set(numbersOf(written).filter((n) => !givenNumbers.has(n)))];
    if (numbers.length > 0) {
      ctx.addIssue({ code: "custom", message: `the numbers ${numbers.join(", ")} are not in the message; write no number that is not there` });
    }
    const money = [...new Set(moneyWordsOf(written))];
    if (money.length > 0) {
      ctx.addIssue({ code: "custom", message: `"${money.join('", "')}": never write about money, fees or budgets` });
    }
  });
}

/**
 * ai.md: in memory, keyed by Opportunity id, the Query as text, the Data
 * Version and the language. Each Pitch is kept with the facts it was written
 * from: `db:reset` starts the Data Version again at 1, so the same key can
 * come back with other data behind it.
 */
const cache = new Map<string, { facts: string; asked: Promise<Pitch> }>();
/** Far more than one demo opens; the oldest goes first. */
const CACHE_SIZE = 200;

export const clearPitchCache = () => cache.clear();

type Lists = { data: ActiveData; dataVersion: number };

/**
 * The Opportunity as the Engine returns it now for this Query. The request
 * is not taken on its word: a card sent under the id of another would
 * otherwise be written, and cached, as that other card.
 */
function engineOpportunity(body: PitchBody, data: ActiveData, today: string): Opportunity {
  for (const member of body.opportunity.members) {
    if (!data.talents.some((talent) => talent.id === member.id)) {
      throw new PitchRefusal("not_found", `Talent ${member.id} is not in Active Data`);
    }
  }
  const found = runEngine(body.query, data, today).opportunities.find((o) => o.id === body.opportunity.id);
  if (found === undefined || !isDeepStrictEqual(found, body.opportunity)) {
    const message = "opportunity: not the Opportunity the Engine returns for this Query; run the Query again first";
    throw new PitchRefusal("invalid_request", message);
  }
  return found;
}

/**
 * @param store Active Data and its Data Version, read for this request.
 * @param today `YYYY-MM-DD`, read once by the endpoint.
 * @throws PitchRefusal when the request cannot become a Pitch; AiError from the model client.
 */
export async function pitch(body: PitchBody, store: Lists, today: string, call: typeof callModel): Promise<PitchAnswer> {
  if (body.dataVersion !== store.dataVersion) {
    const message = `dataVersion ${body.dataVersion} is not the current Data Version ${store.dataVersion}; run the Query again first`;
    throw new PitchRefusal("invalid_request", message);
  }
  const unknownIds = findUnknownQueryIds(body.query, store.data);
  if (unknownIds.length > 0) {
    throw new PitchRefusal("invalid_request", `query: rule 7: not in Active Data: ${unknownIds.join(", ")}`);
  }
  // Before the cache: a request that would be refused is refused also when its Pitch is known.
  const opportunity = engineOpportunity(body, store.data, today);
  const facts = pitchFacts({ ...body, opportunity }, store.data, today);

  const key = JSON.stringify([opportunity.id, body.query, body.dataVersion, body.language]);
  const known = cache.get(key);
  if (known !== undefined && known.facts === facts) return { pitch: await known.asked, cached: true };

  const { talents, projects, brands } = store.data;
  const names = [...talents.map((t) => t.name), ...projects.map((p) => p.title), ...brands.map((b) => b.name)];
  // The promise is kept, not the Pitch: two requests for one card make one model call.
  const asked = call({ job: "pitch", system: PITCH_INSTRUCTIONS, user: facts, schema: pitchOutputSchema(facts, body.language, names) });
  cache.delete(key);
  cache.set(key, { facts, asked });
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value as string);
  try {
    return { pitch: await asked, cached: false };
  } catch (error) {
    // A failed call is not an answer: the next request asks again.
    if (cache.get(key)?.asked === asked) cache.delete(key);
    throw error;
  }
}
