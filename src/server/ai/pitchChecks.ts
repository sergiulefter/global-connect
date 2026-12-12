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
const SERVICES = [
  "YouTube", "TikTok", "Instagram", "TV", "Twitch", "Facebook", "Spotify", "Snapchat", "Twitter", "LinkedIn", "Netflix",
  "Discord", "Pinterest", "Telegram", "WhatsApp", "Reddit", "SoundCloud", "Deezer", "Patreon", "Vimeo",
];

/**
 * Whether the text holds the word as a whole word, also with the Romanian
 * article: "Instagramul", "YouTube-ul", "TikTokului". Nothing longer:
 * "YouTubers" are people, not YouTube.
 */
function mentions(text: string, word: string): boolean {
  return new RegExp(`${START}${escaped(plain(word))}(?:-?(?:ul|ului))?${END}`, "u").test(plain(text));
}

/** The Platforms and online services a text names, as SERVICES spells them: those a request to revise the idea asks for. */
export function servicesNamed(text: string): string[] {
  return SERVICES.filter((service) => mentions(text, service));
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
export function platformProblems(pitch: Pitch, platforms: string[], facts: string): string[] {
  const problems: string[] = [];
  // "how comedians live" names no Platform: Live counts only written as one.
  const named = (platform: string) => (plain(platform) === "live" ? namesLive(pitch.text) : mentions(pitch.text, platform));
  if (platforms.length > 0 && !platforms.some(named)) {
    problems.push(`text names no platform for the idea; name one of: ${platforms.join(", ")}`);
  }
  const fields = [pitch.title, pitch.text];
  const foreign = SERVICES.filter((service) => fields.some((field) => mentions(field, service)) && !mentions(facts, service));
  // Each field on its own: joined, a text that begins "Live sessions" would stand inside a sentence after the title.
  if (fields.some(namesLive) && !mentions(facts, "Live")) foreign.push("Live");
  if (foreign.length > 0) {
    const only = platforms.length > 0 ? `name only: ${platforms.join(", ")}` : "name no platform";
    problems.push(`"${foreign.join('", "')}" is not in the message; ${only}`);
  }
  return problems;
}
