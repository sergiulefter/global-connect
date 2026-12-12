import type { Pitch } from "../../shared/api";

// What ai.md, Job 3 asks of a Pitch beyond its lengths, checked on the text
// the model wrote: the Platform of the idea and the names in the next
// steps. Each problem is a sentence the model reads when its answer goes
// back to it.

/** What the card allows: the Platforms the idea may name, and the Talents and Projects the facts name. */
export type PitchCard = { platforms: string[]; people: string[]; projects: string[] };

/** Without diacritics: the model writes "Dracea" as often as "Drăcea". */
const bare = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "");
const plain = (text: string) => bare(text).toLowerCase();
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The edges of a whole word. */
const START = "(?<![\\p{L}\\p{N}])";
const END = "(?![\\p{L}\\p{N}])";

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

/**
 * "Live" as a Platform is written with its capital inside a sentence ("pe
 * YouTube și Live"). "un spectacol live" and "Live sessions" are formats.
 */
const namesLive = (text: string) => /(?<=[\p{L}\p{N},]\s)Live(?![\p{L}\p{N}])/u.test(text);

/**
 * `text` names one of the Platforms the idea may name, when there is one;
 * and nothing the model wrote names a Platform or another online service
 * that the facts do not contain.
 */
export function platformProblems(pitch: Pitch, card: PitchCard, facts: string): string[] {
  const problems: string[] = [];
  if (card.platforms.length > 0 && !card.platforms.some((platform) => mentions(pitch.text, platform))) {
    problems.push(`text names no platform for the idea; name one of: ${card.platforms.join(", ")}`);
  }
  const written = [pitch.title, pitch.text, ...pitch.nextSteps].join(" ");
  const foreign = SERVICES.filter((service) => mentions(written, service) && !mentions(facts, service));
  if (namesLive(written) && !mentions(facts, "Live")) foreign.push("Live");
  if (foreign.length > 0) {
    const only = card.platforms.length > 0 ? `name only: ${card.platforms.join(", ")}` : "name no platform";
    problems.push(`"${foreign.join('", "')}" is not in the message; ${only}`);
  }
  return problems;
}

/**
 * One word of a name as a pattern, also declined: Romanian changes the last
 * vowel, so "Antonia" is also "Antoniei" and "Tania" is "Taniei". A short
 * word, or one that ends in a consonant, only as it is.
 */
function declinable(word: string): string {
  const stem = word.replace(/[aeiou]$/i, "");
  return stem !== word && stem.length >= 4 ? `${escaped(stem)}(?:a|e|i|o|u|ei|ii|ul|ului)` : escaped(word);
}

/**
 * Whether the step names the Talent. The whole name always counts. One word
 * of it counts ("Codin") only when it is written as a name: with its capital
 * and not as the first word, where the verb stands. "Connect with the team"
 * does not name Connect-R.
 */
function namesTalent(step: string, name: string): boolean {
  const words = bare(name).match(/[\p{L}\p{N}]+/gu) ?? [];
  if (words.length === 0) return false;
  const whole = words.map((word) => declinable(word.toLowerCase())).join("[^\\p{L}\\p{N}]+");
  if (new RegExp(`${START}${whole}${END}`, "u").test(plain(step))) return true;
  return words
    .filter((word) => word.length >= 4)
    .some((word) => [...bare(step).matchAll(new RegExp(`${START}${declinable(word)}${END}`, "gu"))].some((match) => match.index > 0));
}

const namesProject = (step: string, title: string) => new RegExp(`${START}${escaped(plain(title))}${END}`, "u").test(plain(step));

/** Each next step names a Talent or a Project of the facts: "Check availability." tells the reader nothing. */
export function nextStepProblems(pitch: Pitch, card: PitchCard): { index: number; message: string }[] {
  return pitch.nextSteps.flatMap((step, index) => {
    const named = card.people.some((name) => namesTalent(step, name)) || card.projects.some((title) => namesProject(step, title));
    return named ? [] : [{ index, message: "names no person and no project of the message; write the full name of the person the step is about" }];
  });
}
