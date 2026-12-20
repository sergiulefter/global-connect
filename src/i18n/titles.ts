/*
  Project titles on the answer screen (design-system.md, "Text of an answer").
  A catalogue title is a record: it can hold the series, the episode, the
  cast, the stage and the date. A card needs only the name of the Project.
*/
import type { ProjectType } from "@/shared/enums";

/** The longest Project name in a sentence or a card. */
export const SHORT_TITLE_MAX = 40;

export interface TitleParts {
  /** The name of the Project, at most SHORT_TITLE_MAX characters. */
  short: string;
  /** The day, for one show of a programme. */
  date: string | null;
  /** The artists, guests or theme left out of `short`. */
  rest: string;
}

const SEPARATORS = /\s+(?:·|\||–|-|I)\s+/;
const DATE = /^\d{1,2} \p{L}+ \d{4}$/u;
const EPISODE = /^(?:S\d+\s*)?(?:Ep\.?\s*\d+|Episodul \d+|S\d+Ep\d+|#\d+)/i;
const FEATURING = /\s*\((?:feat|ft|cu)\.? [^)]*\)/i;
const CREDIT = /\s(?:x|feat\.?|ft\.?|&)\s/i;

/** Cut at a word, with "…". */
export const cutTitle = (text: string, max = SHORT_TITLE_MAX) => {
  if (text.length <= max) return text;
  const words = text.slice(0, max - 1).replace(/\s+\S*$/, "");
  return words.replace(/(?:[\s,.:;–-]|\s(?:cu|de|din|la|in|în|si|și|with|and|the|of))+$/i, "") + "…";
};

/** "Show cu {guest} …" without the guest, when what is left still names something. */
function withoutGuest(text: string, people: readonly string[]): string {
  const at = text.search(/ cu /i);
  if (at < 8) return text;
  const guest = text.slice(at + 4).toLowerCase();
  return people.some((name) => guest.startsWith(name)) ? text.slice(0, at) : text;
}

/** `people`: the names of all Talents in lower case. */
export function titleParts(title: string, type: ProjectType, people: readonly string[]): TitleParts {
  const names = (text: string) => {
    const low = text.toLowerCase();
    return people.some((name) => low === name || low.startsWith(name + " ") || low.startsWith(name + ",") || low.endsWith(" " + name));
  };
  const pieces = title.split(SEPARATORS).map((s) => s.trim()).filter(Boolean);
  const date = pieces.find((p) => DATE.test(p)) ?? null;
  const parts = pieces.filter((p) => p !== date);
  const left: string[] = [];
  let kept: string[];

  if (type === "song" || type === "music_video") {
    // Usually "artists · song", sometimes "song - artists".
    const isSong = (p?: string) => !!p && !CREDIT.test(p.replace(FEATURING, "")) && !names(p);
    const song = isSong(parts[1]) ? parts[1] : parts.find(isSong) ?? parts[parts.length - 1];
    kept = [song.replace(/\s*\([^)]*\)/g, "").trim() || song];
    left.push(...parts.filter((p) => p !== song), ...(song.match(/\(([^)]*)\)/g) ?? []).map((p) => p.slice(1, -1)));
  } else {
    const [first, ...others] = parts;
    const head = withoutGuest(first, people);
    if (head !== first) left.push(first.slice(head.length).trim());
    const cast = (p: string) => !EPISODE.test(p) && (p.includes(",") || names(p));
    left.push(...others.filter(cast));
    const [second, ...more] = others.filter((p) => !cast(p));
    const both = second && `${head}, ${second}`;
    kept = both && both.length <= SHORT_TITLE_MAX ? [both] : [head];
    left.push(...(both && kept[0] === both ? more : second ? [second, ...more] : []));
  }
  return { short: cutTitle(kept[0].replace(/"/g, "")), date, rest: left.join(", ") };
}
