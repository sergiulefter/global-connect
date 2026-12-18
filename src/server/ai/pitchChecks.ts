import { services } from "../../shared/pitchConstraints";
import type { ProjectType } from "../../shared/enums";
import type { Pitch } from "../../shared/api";

// What ai.md, Job 3 asks of a Pitch beyond its lengths, checked on the title
// and the text the model wrote: the Platform of the idea. Each problem is a
// sentence the model reads when its answer goes back to it.

/** Without diacritics, lower case: the model writes "Youtube" as often as "YouTube". */
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The edges of a whole word. */
const START = "(?<![\\p{L}\\p{N}])";
const END = "(?![\\p{L}\\p{N}])";

/** The label of the list the Pitch no longer has, in either language, as `plain` gives the text. */
const NEXT_STEPS = /(?<![\p{L}\p{N}])(next steps?|pasul urmator|pasii urmatori|urmatorul pas|urmatorii pasi)(?![\p{L}\p{N}])/u;

/**
 * The Pitch has no next steps, so the text may not bring them back under
 * their label: "Next step: contact Drăcea." Only the label is caught; what
 * else counts as advice is left to the prompt.
 */
export function nextStepsProblems(pitch: Pitch): string[] {
  const label = NEXT_STEPS.exec(plain(`${pitch.title} ${pitch.text}`))?.[0];
  return label === undefined ? [] : [`"${label}": the pitch has no next steps; end the text with the idea`];
}

/**
 * Names a model writes for where a video or a show goes. The first four are
 * Platforms of the data model; the rest are not, and a model reaches for
 * them by habit. "Live" is checked apart, below.
 */
const SERVICES: string[] = services.filter((s) => s !== "Live");

/**
 * Whether the text holds the word as a whole word, also with the Romanian
 * article: "Instagramul", "YouTube-ul", "TikTokului". Nothing longer:
 * "YouTubers" are people, not YouTube.
 */
function mentions(text: string, word: string): boolean {
  return new RegExp(`${START}${escaped(plain(word))}(?:-?(?:ul|ului))?${END}`, "u").test(plain(text));
}

/**
 * "Live" as a Platform is written with its capital inside a sentence ("pe
 * YouTube și Live"). "un spectacol live" and "Live sessions" are formats,
 * and "how comedians live" is a verb.
 */
const namesLive = (text: string) => /(?<=[\p{L}\p{N},]\s)Live(?![\p{L}\p{N}])/u.test(text);

/**
 * `text` names one of the Platforms the idea may name, when there is one;
 * and neither the title nor the text names a Platform or another online
 * service that the facts do not contain.
 *
 * @param platforms The Platforms the idea may name, as the facts word them.
 */
export function platformProblems(pitch: Pitch, platforms: string[], facts: string, restricted = false): string[] {
  const problems: string[] = [];
  // "how comedians live" names no Platform: Live counts only written as one.
  const named = (platform: string) => (plain(platform) === "live" ? namesLive(pitch.text) : mentions(pitch.text, platform));
  if (platforms.length > 0 && !platforms.some(named)) {
    problems.push(`text names no platform for the idea; name one of: ${platforms.join(", ")}`);
  }
  const fields = [pitch.title, pitch.text];
  if (restricted) {
    const denied = SERVICES.filter((s) => !platforms.includes(s) && fields.some((field) => mentions(field, s)));
    if (!platforms.includes("Live") && fields.some(namesLive)) denied.push("Live");
    if (denied.length) problems.push(`omit ${denied.join(", ")} from both title and text`);
    return problems;
  }
  const foreign = SERVICES.filter((service) => fields.some((field) => mentions(field, service)) && !mentions(facts, service));
  // Each field on its own: joined, a text that begins "Live sessions" would stand inside a sentence after the title.
  if (fields.some(namesLive) && !mentions(facts, "Live")) foreign.push("Live");
  if (foreign.length > 0) {
    const only = platforms.length > 0 ? `name only: ${platforms.join(", ")}` : "name no platform";
    problems.push(`"${foreign.join('", "')}" is not in the message; ${only}`);
  }
  return problems;
}

/** Check changes of medium in a new idea.
 * A platform or a reference to a past video alone is not a format change. */
export function ideaProblems(pitch: Pitch, type?: ProjectType) {
  if (!type) return [];
  const text = plain(pitch.text).replaceAll("’", "'");
  if (type === "live_show" && /\b(?:in fiecare episod|episod de episod|mai multe episoade|each episode|every episode|multiple episodes|weekly series)\b/.test(text)) {
    return ["describe a single live stage performance, without a recurring episode format"];
  }
  if (type === "song" && /\b(?:formatul video|(?:pentru|intr-un|un) (?:un )?(?:videoclip|clip)(?: muzical)?|videoclipul (?:va|incepe|arata)|(?:for|in) (?:a |an |the )?(?:youtube |tiktok |music )*video|(?:film|shoot|create) a (?:music )?video|camera (?:pans|zooms|cuts|pulls)|(?:the )?video (?:will|opens|starts|begins))\b/.test(text)) {
    return ["describe the song itself, without video production or camera directions"];
  }
  return [];
}

/** These metrics are never supplied as Pitch evidence. Even small figures
 * (or a number coinciding with a date) cannot substantiate them. */
export function claimProblems(pitch: Pitch) {
  const text = plain(`${pitch.title} ${pitch.text}`);
  const unsupported = /\b\d+(?:[.,]\d+)?\s*(?:(?:k|m|million|milioane|mii)\s+)?(?:de )?(?:awards?|premii|followers?|urmaritori|views?|vizuali[sz]ari|subscribers?|abonati|likes?|aprecieri|streams?|ascultari)\b/;
  const guaranteed = /\b(?:guarantees?|guaranteed|will succeed|garanteaza|garantam|garantat[aei]?|succes sigur)\b/;
  const problems: string[] = [];
  const inventedRecording = /\b(?:(?:a |the |their )?(?:song|track|demo|recording|verse) (?:they )?(?:started|recorded|wrote|began|left unfinished) (?:years ago|last year|in the past)|(?:their|an?) (?:old|unreleased|unfinished|forgotten) (?:demo|recording)|(?:piesa|demo|melodie|inregistrare) (?:pe care au inceput o|inceputa|inregistrata|scrisa) (?:acum |cu )?(?:ani|mult timp) in urma|(?:vechiul lor|vechea lor) (?:demo|inregistrare))\b/;
  if (inventedRecording.test(text.replace(/[-’]/g, " "))) problems.push("Do not invent an earlier recording. Describe a new song or action starting now.");
  if (unsupported.test(text)) problems.push("omit unsupported awards, audience and engagement figures");
  if (guaranteed.test(text)) problems.push("present an idea without promising a result");
  return problems;
}

export function fixedCastProblems(pitch: Pitch, members: { name: string }[], nonMusic = false) {
  const text = plain(pitch.text);
  const problems: string[] = [];
  // Match longer stage names first. Andra Gogan alone is not both
  // Andra Gogan and Andra.
  let remaining = text;
  const stageNames = members.map(({ name }) => name.split(" (")[0]).sort((a, b) => b.length - a.length);
  for (const name of stageNames) {
    const base = plain(name);
    const forms = base.endsWith("a") ? [base, base.slice(0, -1) + "ei"] : [base];
    const before = remaining;
    for (const form of forms) remaining = remaining.replace(new RegExp(START + escaped(form) + END, "gu"), " ");
    if (before === remaining) {
      problems.push(`Give ${name} a distinct action and use their full name in the text`);
    }
  }
  if (nonMusic && /\b(?:sing|sings|singing|songs?|concerts?|canta|cante|cantand|piesa|refren|melodie|muzical\w*)\b/.test(text)) {
    problems.push("Focus on a non-musical activity without a song or performance");
  }
  return problems;
}
