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
 * YouTube și Live"). "un spectacol live" and "Live sessions" are formats,
 * and "how comedians live" is a verb.
 */
const namesLive = (text: string) => /(?<=[\p{L}\p{N},]\s)Live(?![\p{L}\p{N}])/u.test(text);

/**
 * `text` names one of the Platforms the idea may name, when there is one;
 * and nothing the model wrote names a Platform or another online service
 * that the facts do not contain.
 */
export function platformProblems(pitch: Pitch, card: PitchCard, facts: string): string[] {
  const problems: string[] = [];
  // "how comedians live" names no Platform: Live counts only written as one.
  const named = (platform: string) => (plain(platform) === "live" ? namesLive(pitch.text) : mentions(pitch.text, platform));
  if (card.platforms.length > 0 && !card.platforms.some(named)) {
    problems.push(`text names no platform for the idea; name one of: ${card.platforms.join(", ")}`);
  }
  const fields = [pitch.title, pitch.text, ...pitch.nextSteps];
  const foreign = SERVICES.filter((service) => fields.some((field) => mentions(field, service)) && !mentions(facts, service));
  // Each field on its own: joined, a text that begins "Live sessions" would stand inside a sentence after the title.
  if (fields.some(namesLive) && !mentions(facts, "Live")) foreign.push("Live");
  if (foreign.length > 0) {
    const only = card.platforms.length > 0 ? `name only: ${card.platforms.join(", ")}` : "name no platform";
    problems.push(`"${foreign.join('", "')}" is not in the message; ${only}`);
  }
  return problems;
}

/** A letter in either case; anything else as it is. */
const anyCase = (text: string) =>
  [...text].map((c) => (c.toLowerCase() === c.toUpperCase() ? escaped(c) : `[${escaped(c.toLowerCase())}${escaped(c.toUpperCase())}]`)).join("");

/**
 * One word of a name as a pattern. Its first character as the name has it:
 * a name is written with its capital, a verb that looks like it is not
 * ("guess who is free" does not name Guess Who). The rest in either case:
 * "Inna" is INNA. A word that ends in "a" also in the one form Romanian
 * declines it to: "Antoniei", "Taniei", "Ancăi". No other ending:
 * "Antonio" is someone else.
 */
function nameWord(word: string): string {
  const [first, ...rest] = [...word];
  const body = rest.join("");
  if (!/a$/i.test(body)) return `${escaped(first)}${anyCase(body)}`;
  return `${escaped(first)}${anyCase(body.slice(0, -1))}(?:[aA]|[eE][iI]|[aA][iI])`;
}

/**
 * Whether the step names the Talent or the Project: the whole name or title,
 * every word of it, in order. One word of a longer name is not enough:
 * "Connect with the team" does not name Connect-R, wherever in the step it
 * stands, and "talk to their mentors" does not name "Mentorii".
 */
function names(step: string, name: string): boolean {
  const words = bare(name).match(/[\p{L}\p{N}]+/gu) ?? [];
  if (words.length === 0) return false;
  return new RegExp(`${START}${words.map(nameWord).join("[^\\p{L}\\p{N}]+")}${END}`, "u").test(bare(step));
}

/** Each next step names a Talent or a Project of the facts: "Check availability." tells the reader nothing. */
export function nextStepProblems(pitch: Pitch, card: PitchCard): { index: number; message: string }[] {
  return pitch.nextSteps.flatMap((step, index) => {
    const named = [...card.people, ...card.projects].some((name) => names(step, name));
    return named ? [] : [{ index, message: "names no person and no project of the message; write the full name of the person the step is about" }];
  });
}
