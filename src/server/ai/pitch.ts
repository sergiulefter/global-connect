import { fixedVideo, videoRevisionProblem } from "./pitchVideo";
import { proposesReturn, unavailableSeries } from "./pitchSeries";
import { isDeepStrictEqual } from "node:util";
import { runEngine } from "../../engine/engine";
import type { ActiveData } from "../../shared/activeData";
import { PITCH_SENTENCES, pitchSchema, type Language, type Pitch, type PitchAnswer, type PitchBody } from "../../shared/api";
import { asksForAnother, directions, mergeConstraints } from "../../shared/pitchConstraints";
import { constraintProblems, revisionContext } from "./pitchConstraints";
import { canPitch, type Opportunity } from "../../shared/opportunity";
import { findUnknownQueryIds, projectPlacement } from "../../shared/query";
import { currentProvider, type callModel } from "./modelClient";
import { fixedCastProblems, claimProblems, ideaProblems, nextStepsProblems, platformProblems } from "./pitchChecks";
import { anotherDirection } from "./pitchDirection";
import { agreementProblem, languageProblems, popularityProblems, repeatsIdea, sameDraftText } from "./pitchQuality";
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
    for (const message of languageProblems(pitch, language)) problem("language", message, ["text"]);
    for (const message of [...claimProblems(pitch), ...popularityProblems(pitch)]) problem("claim", message, ["text"]);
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
    input.query = { ...body.query, resultType: "groups", projectType: opportunity.ideaType,
      ...(body.query.additionalTalentIds.length && { anchorType: null, anchorId: null }) };
  }
  const blocked = unavailableSeries(input, store.data, today);
  const facts = pitchFacts(input, store.data, today, blocked);
  const { talents, projects, brands } = store.data;
  // A sentence may start with a lowercase stage name without its alias.
  const names = [
    ...talents.map(t => t.name), ...opportunity.members.map(m => m.name.split(" (")[0]),
    ...projects.map(p => p.title), ...brands.map(b => b.name),
  ];

  const initial = input.query.ideaConstraints;
  const revision = input.revise;
  const constraints = revision ? mergeConstraints(revision.constraints ?? initial ?? [], revision.request, initial) : initial;
  if (constraints === null) throw new PitchRefusal("invalid_request", "Resolve contradictory Pitch requirements first");
  const { allowed, restricted, instructions } = revisionContext(constraints ?? [], ideaPlatformNames(input, store.data));
  const platforms = allowed.length ? allowed.join(", ") : "none (write the idea without a platform)";
  const base = facts.replace(/Platforms the idea may name: [^\n]*$/, `Platforms the idea may name: ${platforms}`);
  const fixed = opportunity.ideaType && input.query.additionalTalentIds.length > 0;
  const duration = fixed && constraints?.some((c) => c.kind === "duration")
    ? "\nStart the text with the duration in digits of the WHOLE piece, never just a verse, scene or action." : "";
  const continuity = fixed && constraints?.some((c) => c.kind === "feature" && c.name === "oneTake" && !c.exclude)
    ? "\nKeep the action physically possible in one place in real time. Keep the previous action, object and punchline in frame. No instant relocations, doubles, cuts or special effects." : "";
  const another = revision && asksForAnother(revision.request);
  const reset = another ? "\nThe previous draft is shown only to avoid repeating it. Discard its edits, tone and scene. Apply only the current requirements." : "";
  const change = another ? fixedVideo(input)
    ? "\nChange the interaction and title completely. Leave the old game behind. Keep all explicit requirements."
    : anotherDirection(input, revision.idea) : "";
  const silent = revision && directions(revision.request).some(c => c.kind === "feature" && c.name === "dialogue" && c.exclude);
  const reaction = !silent ? "" : body.language === "ro"
    ? "\nAdaugă un gest nou, vizibil, prin care unul răspunde celuilalt fără cuvinte. Păstrează gluma și finalul."
    : "\nAdd one new visible gesture in response to the other person. Preserve the joke and ending.";
  const preserve = revision && !another
    ? "\nEdit this draft in place. Keep its title, setting, roles and ending unless explicitly changed. Keep any comic reaction. A change of platform or length must leave the story intact."
    : "";
  const message = revision
    ? `${base}\n\n# The idea the team sees now\nTitle: ${revision.idea.title}\nText: ${revision.idea.text}${instructions}${preserve}${reaction}\n\n# What the team asks\n${revision.request}${duration}${continuity}${reset}${change}`
    : base + instructions + duration + continuity;
  const format = opportunity.ideaType ?? (input.query.projectType === "song" ? "song" : undefined);
  const schema = pitchOutputSchema(message, body.language, names, allowed, restricted, format).superRefine((draft, ctx) => {
    const problems = constraintProblems(draft, constraints ?? []);
    if (proposesReturn(draft, blocked)) {
      problems.push("A guest has already been on that series and cannot return. Invent a new format with a different name.");
    }
    if (revision && !another && sameDraftText(draft.text, revision.idea.text) &&
        !/\b(?:titlu\w*|title|rename|retitle)\b/i.test(revision.request)) {
      problems.push("You copied the previous text. Apply the edit to the same scene. Add a specific reaction if the requirement is already met.");
    }
    if (another && repeatsIdea(draft, revision.idea)) {
      problems.push("Change both the title and the idea. Invent a different action and payoff for these participants.");
    }
    if (revision && fixedVideo(input)) {
      const problem = videoRevisionProblem(draft, revision);
      if (problem) problems.push(problem);
    }
    if (fixed) {
      if (body.language === "ro") {
        for (const { id, name } of opportunity.members) {
          const problem = agreementProblem(draft.text, name, talents.find(t => t.id === id)?.gender);
          if (problem) problems.push(problem);
        }
      }
      problems.push(...fixedCastProblems(draft, opportunity.members, input.query.nonMusic));
    }
    for (const problem of problems) {
      ctx.addIssue({ code: "custom", path: ["text"], message: problem, params: { rule: "revision" } });
    }
  });
  const generate = () => call({ job: "pitch", system: PITCH_INSTRUCTIONS, user: message, schema });
  if (revision) return { pitch: await generate(), cached: false, constraints };

  const key = JSON.stringify([currentProvider(), opportunity.id, body.query, body.dataVersion, body.language]);
  const known = cache.get(key);
  const extra = constraints ? { constraints } : {};
  if (known && known.facts === facts) return { pitch: await known.asked, cached: true, ...extra };
  const asked = generate();
  cache.delete(key);
  cache.set(key, { facts, asked });
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value as string);
  try {
    return { pitch: await asked, cached: false, ...extra };
  } catch (error) {
    // A failed call is not an answer: the next request asks again.
    if (cache.get(key)?.asked === asked) cache.delete(key);
    throw error;
  }
}
