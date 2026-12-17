import { isDeepStrictEqual } from "node:util";
import { runEngine } from "../../engine/engine";
import type { ActiveData } from "../../shared/activeData";
import { PITCH_SENTENCES, pitchSchema, type Language, type Pitch, type PitchAnswer, type PitchBody } from "../../shared/api";
import { mergeConstraints } from "../../shared/pitchConstraints";
import { constraintProblems, revisionContext } from "./pitchConstraints";
import { canPitch, type Opportunity } from "../../shared/opportunity";
import { findUnknownQueryIds, projectPlacement } from "../../shared/query";
import { currentProvider, type callModel } from "./modelClient";
import { claimProblems, ideaProblems, nextStepsProblems, platformProblems } from "./pitchChecks";
import { PitchRefusal, pitchFacts } from "./pitchFacts";
import { ideaPlatformNames } from "./pitchPlatforms";
import { PITCH_INSTRUCTIONS } from "./pitchPrompt";
import { sentenceCount } from "./sentences";

// Job 3, Pitch (docs/01-architecture/ai.md): one Opportunity in, a title and
// a short text out. The only model text the Interface shows, so what the
// prompt forbids is also checked here where it can be.

/** Every number of a text, as its digits: "12.500" and "12 500" both give 12 and 500. */
const numbersOf = (text: string): string[] => text.match(/\d+/g) ?? [];

/**
 * The numbers of a text that could be a fact: above 100 or a percentage.
 * A small count describes the idea itself ("3 episoade", "24 de ore") and
 * is allowed; an audience size or a share is never written unless given.
 */
const factNumbersOf = (text: string): string[] =>
  [...text.matchAll(/\d+(?:[.,\s]\d{3})*(\s*%)?/g)].flatMap((m) => {
    const digits = m[0].match(/\d+/g) ?? [];
    const whole = Number(digits.join(""));
    return m[1] !== undefined || whole > 100 || digits.length > 1 ? digits : [];
  });

/** Words about money, Romanian and English, without diacritics. Whole words: "cost" is not in "Costi". */
const MONEY_WORDS =
  /(?<![\p{L}\p{N}])(buget\p{L}*|onorari\p{L}*|tarif\p{L}*|cost|costul|costuri\p{L}*|costa|pret|pretul|preturi\p{L}*|bani|banii|euro|lei|fee|fees|budget\p{L}*|price\p{L}*|costs|money|payment\p{L}*)(?![\p{L}\p{N}])/giu;
const moneyWordsOf = (text: string): string[] =>
  (text.normalize("NFD").replace(/\p{M}/gu, "").match(MONEY_WORDS) ?? []).map((word) => word.toLowerCase());

/**
 * The schema the model client validates with: the lengths of ai.md, 2 to 5
 * sentences, no number that the facts do not contain, no word about money,
 * and, for a card, the Platform of the idea. An answer that breaks one goes
 * back to the model once.
 *
 * @param language The language of the Pitch, for the sentence count.
 * @param names Names that may hold a full stop: the Talents, Projects and Brands of Active Data.
 * @param platforms The Platforms the idea of the card may name; without them the Platform is not checked.
 */
export function pitchOutputSchema(
  facts: string, language: Language, names: string[] = [], platforms?: string[],
  restricted = false, ideaType?: Opportunity["ideaType"],
) {
  const givenNumbers = new Set(numbersOf(facts));
  return pitchSchema.superRefine((pitch, ctx) => {
    const problem = (rule: string, message: string, path: string[] = []) =>
      ctx.addIssue({ code: "custom", path, message, params: { rule } });
    if (platforms !== undefined) {
      for (const message of platformProblems(pitch, platforms, facts, restricted)) problem("platform", message, ["text"]);
    }
    for (const message of ideaProblems(pitch, ideaType)) problem("format", message, ["text"]);
    for (const message of claimProblems(pitch)) problem("claim", message, ["text"]);
    for (const message of nextStepsProblems(pitch)) problem("next_steps", message, ["text"]);
    const sentences = sentenceCount(pitch.text, names, language);
    if (sentences < PITCH_SENTENCES.min || sentences > PITCH_SENTENCES.max) {
      const message = `${sentences} sentences; write ${PITCH_SENTENCES.min} to ${PITCH_SENTENCES.max} sentences`;
      problem("sentences", message, ["text"]);
    }
    const written = `${pitch.title} ${pitch.text}`;
    const numbers = [...new Set(factNumbersOf(written).filter((n) => !givenNumbers.has(n)))];
    if (numbers.length > 0) {
      problem("number", `the numbers ${numbers.join(", ")} are not in the message; write no audience size, share or other figure that is not there`);
    }
    const money = [...new Set(moneyWordsOf(written))];
    if (money.length > 0) {
      problem("money", `"${money.join('", "')}": never write about money, fees or budgets`);
    }
  });
}

/**
 * ai.md: in memory, keyed by Model Provider, Opportunity id, the Query as text, the Data
 * Version and the language. Each Pitch is kept with the facts it was written
 * from. A restored Store could reuse the same Data Version.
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
  if (!canPitch(found)) throw new PitchRefusal("invalid_request", "The listed Open Roles cannot accommodate this Opportunity");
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
  // Keep the original Query as cache key. The facts and platforms use the
  // same Project Target the Engine used to evaluate this Talent.
  const input: PitchBody = { ...body, opportunity };
  if (opportunity.project) {
    input.query = projectPlacement(body.query, opportunity.project.id);
  }
  if (opportunity.ideaType) {
    input.query = { ...body.query, resultType: "groups", projectType: opportunity.ideaType };
  }
  const facts = pitchFacts(input, store.data, today);
  const { talents, projects, brands } = store.data;
  const names = [...talents.map((t) => t.name), ...projects.map((p) => p.title), ...brands.map((b) => b.name)];

  if (body.revise !== undefined) return revised(input, facts, names, store.data, call);

  const key = JSON.stringify([currentProvider(), opportunity.id, body.query, body.dataVersion, body.language]);
  const known = cache.get(key);
  if (known !== undefined && known.facts === facts) return { pitch: await known.asked, cached: true };

  const platforms = ideaPlatformNames(input, store.data);
  // The promise is kept, not the Pitch: two requests for one card make one model call.
  const asked = call({ job: "pitch", system: PITCH_INSTRUCTIONS, user: facts, schema: pitchOutputSchema(facts, body.language, names, platforms, false, opportunity.ideaType) });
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

/**
 * ai.md, revising the idea: the same facts, then the idea on screen and what
 * the team asks. A Platform the request names is the one the idea names.
 * Never cached: asking again is asking for another version.
 */
async function revised(body: PitchBody, facts: string, names: string[], data: ActiveData, call: typeof callModel): Promise<PitchAnswer> {
  const { idea, request, constraints: retained = [] } = body.revise!;
  const constraints = mergeConstraints(retained, request);
  if (!constraints) throw new PitchRefusal("invalid_request", "Resolve contradictory Pitch requirements first");
  const { allowed, restricted, instructions } = revisionContext(constraints, ideaPlatformNames(body, data));
  const platforms = allowed.length ? allowed.join(", ") : "none (write the idea without a platform)";
  const base = facts.replace(/Platforms the idea may name: [^\n]*$/, `Platforms the idea may name: ${platforms}`);
  const message = `${base}\n\n# The idea the team sees now\nTitle: ${idea.title}\nText: ${idea.text}${instructions}\n\n# What the team asks\n${request}`;
  const schema = pitchOutputSchema(message, body.language, names, allowed, restricted, body.opportunity.ideaType).superRefine((draft, ctx) => {
    for (const message of constraintProblems(draft, constraints)) {
      ctx.addIssue({ code: "custom", path: ["text"], message, params: { rule: "revision" } });
    }
  });
  const result = await call({ job: "pitch", system: PITCH_INSTRUCTIONS, user: message, schema });
  return { pitch: result, cached: false, constraints };
}
