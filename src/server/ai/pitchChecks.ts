import type { Pitch } from "../../shared/api";

// What ai.md, Job 3 asks of a Pitch beyond its lengths, checked on the text
// the model wrote: the Platform of the idea and the names in the next
// steps. Each problem is a sentence the model reads when its answer goes
// back to it.

/** What the card allows: the Platforms the idea may name, and the Talents and Projects the facts name. */
export type PitchCard = { platforms: string[]; people: string[]; projects: string[] };

/** Lower case, without diacritics: the model writes "Dracea" as often as "Drăcea". */
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Names a model writes for where a video or a show goes. The first three
 * are Platforms of the data model; the rest are not, and a model reaches for
 * them by habit. "TV" and "Live" are missing on purpose: "un spectacol live"
 * is a format, not the Platform.
 */
const SERVICES = [
  "YouTube", "TikTok", "Instagram", "Twitch", "Facebook", "Spotify", "Snapchat", "Twitter", "LinkedIn", "Netflix",
  "Discord", "Pinterest", "Telegram", "WhatsApp", "Reddit", "SoundCloud", "Deezer", "Patreon", "Vimeo",
];

/** Whether the text holds the word, also with a Romanian ending: "Instagramul", "YouTube-ul". Short words only as they are. */
function mentions(text: string, word: string): boolean {
  const ending = word.length > 4 ? "\\p{L}{0,5}" : "";
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped(plain(word))}${ending}(?![\\p{L}\\p{N}])`, "u").test(plain(text));
}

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
  const given = plain(facts);
  const foreign = SERVICES.filter((service) => mentions(written, service) && !given.includes(plain(service)));
  if (foreign.length > 0) {
    const only = card.platforms.length > 0 ? `name only: ${card.platforms.join(", ")}` : "name no platform";
    problems.push(`"${foreign.join('", "')}" is not in the message; ${only}`);
  }
  return problems;
}

/**
 * Whether the text names the Talent: the whole name, or one of its longer
 * words, also declined. Romanian changes the last vowel of a name:
 * "Antonia" becomes "Antoniei", "Tania Popa" becomes "Taniei Popa".
 */
function namesTalent(text: string, name: string): boolean {
  const written = plain(text);
  if (written.includes(plain(name))) return true;
  const words = written.match(/[\p{L}\p{N}]+/gu) ?? [];
  return (plain(name).match(/[\p{L}\p{N}]{4,}/gu) ?? []).some((part) => {
    const stem = part.replace(/[aeiou]$/, "");
    const declined = (word: string) => stem.length >= 4 && word.startsWith(stem) && /^(a|e|i|o|u|ei|ii|ul|ului)$/.test(word.slice(stem.length));
    return words.some((word) => word === part || declined(word));
  });
}

/** Each next step names a Talent or a Project of the facts: "Check availability." tells the reader nothing. */
export function nextStepProblems(pitch: Pitch, card: PitchCard): { index: number; message: string }[] {
  return pitch.nextSteps.flatMap((step, index) => {
    const named = card.people.some((name) => namesTalent(step, name)) || card.projects.some((title) => plain(step).includes(plain(title)));
    return named ? [] : [{ index, message: "names no person and no project of the message; name the person the step is about" }];
  });
}
