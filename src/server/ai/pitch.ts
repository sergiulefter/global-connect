import type { ActiveData } from "../../shared/activeData";
import { pitchSchema, type Pitch, type PitchAnswer, type PitchBody } from "../../shared/api";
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

/**
 * The schema the model client validates with: the lengths of ai.md, no
 * number that the facts do not contain, and no word about money. A Fee or a
 * Budget is never among the facts, so one the model makes up goes back to it.
 */
export function pitchOutputSchema(facts: string) {
  const givenNumbers = new Set(numbersOf(facts));
  const givenWords = new Set(moneyWordsOf(facts));
  return pitchSchema.superRefine((pitch, ctx) => {
    const written = [pitch.title, pitch.text, ...pitch.nextSteps].join(" ");
    const numbers = [...new Set(numbersOf(written).filter((n) => !givenNumbers.has(n)))];
    if (numbers.length > 0) {
      ctx.addIssue({ code: "custom", message: `the numbers ${numbers.join(", ")} are not in the message; write no number that is not there` });
    }
    const money = [...new Set(moneyWordsOf(written).filter((word) => !givenWords.has(word)))];
    if (money.length > 0) {
      ctx.addIssue({ code: "custom", message: `"${money.join('", "')}": never write about money, fees or budgets` });
    }
  });
}

/** ai.md: in memory, keyed by Opportunity id, the Query as text, the Data Version and the language. */
const cache = new Map<string, Promise<Pitch>>();
/** Far more than one demo opens; the oldest goes first. */
const CACHE_SIZE = 200;

export const clearPitchCache = () => cache.clear();

type Lists = { data: ActiveData; dataVersion: number };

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
  const facts = pitchFacts(body, store.data, today);

  const key = JSON.stringify([body.opportunity.id, body.query, body.dataVersion, body.language]);
  const known = cache.get(key);
  if (known !== undefined) return { pitch: await known, cached: true };

  // The promise is kept, not the Pitch: two requests for one card make one model call.
  const asked = call({ job: "pitch", system: PITCH_INSTRUCTIONS, user: facts, schema: pitchOutputSchema(facts) });
  cache.set(key, asked);
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value as string);
  try {
    return { pitch: await asked, cached: false };
  } catch (error) {
    // A failed call is not an answer: the next request asks again.
    if (cache.get(key) === asked) cache.delete(key);
    throw error;
  }
}

