import { z } from "zod";

// Some services can be requested for an idea without being a Platform
// recorded in the catalogue.
export const services = [
  "YouTube", "TikTok", "Instagram", "TV", "Twitch", "Facebook", "Spotify", "Snapchat", "Twitter", "LinkedIn", "Netflix",
  "Discord", "Pinterest", "Telegram", "WhatsApp", "Reddit", "SoundCloud", "Deezer", "Patreon", "Vimeo", "Live",
] as const;

const features = ["oneTake", "voiceover", "singing", "improvisation", "dialogue", "audience", "voting"] as const;
type Feature = typeof features[number];

const constraintSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("platform"), name: z.enum(services), exclude: z.boolean() }),
  z.strictObject({ kind: z.literal("feature"), name: z.enum(features), exclude: z.boolean() }),
  z.strictObject({ kind: z.literal("duration"), amount: z.int().positive().max(9999),
    unit: z.enum(["seconds", "minutes"]), limit: z.enum(["exact", "max", "min"]) }),
  z.strictObject({ kind: z.literal("note"), text: z.string().trim().min(1).max(200).regex(/^[^\r\n]+$/) }),
]);
export type PitchConstraint = z.infer<typeof constraintSchema>;
type Duration = Extract<PitchConstraint, { kind: "duration" }>;
export const maxPitchNotes = 4;
const key = (c: PitchConstraint) => c.kind === "duration" ? c.kind : c.kind === "note" ? c.text : c.name;
export const pitchConstraintsSchema = z.array(constraintSchema).max(services.length + features.length + maxPitchNotes + 1)
  .refine((list) => new Set(list.map((c) => c.kind + ":" + key(c))).size === list.length &&
    list.filter((c) => c.kind === "note").length <= maxPitchNotes, "Repeated requirement or too many notes");

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[’‘]/g, "'");

export function asksForAnother(request: string) {
  const text = plain(request).trim();
  const another = /\b(?:alta idee|alt concept|idee noua|(?:another|different|new) (?:idea|concept))\b/.exec(text);
  if (!another) return false;
  const before = text.slice(0, another.index).trim();
  return !/\b(?:nu(?: vreau)?|fara|not|no|(?:don't|do not) want)(?: (?:o|un|a))?$/.test(before);
}

// Store a standalone tone edit as a removable note. A later tone
// replaces it without discarding other pinned directions.
function tone(request: string) {
  return /^(?:(?:make it )?(?:funnier|funny|(?:more )?serious)|mai (?:amuzant[ae]?|serios|serioasa))[.!]?$/.test(plain(request).trim());
}

export function durations(text: string): Duration[] {
  const pattern = /(?<![\w.,])(?:(\d{1,4})[ -]*|(?:un|one|a) (?=minut))(?:de )?(secunde?|secunda|seconds?|sec|s|minutes?|minut|min)\b/g;
  const normalized = plain(text);
  return [...normalized.matchAll(pattern)].map((m) => {
    const before = normalized.slice(0, m.index).trimEnd();
    const limit = /\b(?:maximum|maxim|max|at most|up to|no more than|cel mult|pana la|limit[ae]? (?:de|of))$/.test(before) ? "max" :
      /\b(?:minimum|minim|min|at least|cel putin)$/.test(before) ? "min" : "exact";
    return { kind: "duration", amount: Number(m[1] ?? 1), unit: m[2].startsWith("m") ? "minutes" : "seconds", limit };
  });
}

// Keep the vocabulary shared by the draft preview and the server. An
// instruction to change the mood is a one-off unless the team pins it.
const terms: Record<Feature, RegExp> = {
  oneTake: /\b(?:(?:one|single)[ -](?:continuous[ -])?(?:take|shot)|(?:un )?singur(?:a)? (?:cadru|dubla|filmare|priza)|cadru (?:unic|continuu)|plan[ -]secventa|fara (?:taieturi|montaj)|no cuts)\b/,
  voiceover: /\b(?:voice[ -]?over|voce (?:din off|off)|naratiune|narration|narrator|narator)(?:ul|ului|s)?\b/,
  singing: /\b(?:sing|sings|singing|sung|cante|canta|cantat|cantand|cantatul|vocals?)\b/,
  improvisation: /\b(?:improv|improvi[sz]\w*|ad[ -]?lib\w*)\b/,
  dialogue: /\b(?:dialog(?:ue)?s?|dialogul|dialoguri)\b/,
  audience: /\b(?:audience|public|publicul|publicului|spectatori|spectatorii|spectatorilor)\b/,
  voting: /\b(?:vote|votes|voting|vot|voturi|votul|voteaza|votare|votului)\b/,
};

const deny = /\b(?:fara|nu|nici|exclude|elimina|evita|scoate|renunta la|in loc de|in locul|without|no|not|avoid|except|remove|drop|instead of|(?:don't|do not)(?: (?:use|mention|include|want|add))?|nu (?:mai )?(?:folosi|mentiona|include|vreau|adauga))(?: (?:pe|on|the|platforma|any|sa|a|an|un|o|in|intr-o|intr-un))?$/;
const list = /^(?:,?\s*(?:si|sau|ori|and|or|nor|nici|&)\s*|,|\/)$/;
const service = new RegExp("(?<![\\p{L}\\p{N}])(" + services.join("|") + ")(?:-?(?:ul|ului))?(?![\\p{L}\\p{N}])", "giu");

export function directions(text: string) {
  // Treat audience voting as one direction, including when prohibited.
  const normalized = plain(text).replace(/\b(?:audience vot(?:e|ing)|vot(?:ul)? publicului)\b/g, "voting");
  const hits: { at: number; end: number; item: Extract<PitchConstraint, { kind: "feature" | "platform" }> }[] = [];
  for (const match of normalized.matchAll(service)) {
    const name = services.find((s) => plain(s) === match[1])!;
    if (name === "Live" && !/\b(?:pe|on) $/.test(normalized.slice(0, match.index)) && !/\bLive\b/.test(text)) continue;
    hits.push({ at: match.index, end: match.index + match[0].length, item: { kind: "platform", name, exclude: false } });
  }
  for (const name of features) {
    for (const match of normalized.matchAll(new RegExp(terms[name], "g"))) {
      hits.push({ at: match.index, end: match.index + match[0].length, item: { kind: "feature", name, exclude: false } });
    }
  }
  let end = 0;
  let negative = false;
  return hits.sort((a, b) => a.at - b.at).map((hit) => {
    const gap = normalized.slice(end, hit.at).trim();
    // A standalone shot direction starts a new clause in “no voiceover,
    // one take”. A negative still distributes over a list of exclusions.
    const shot = hit.item.name === "oneTake";
    negative = deny.test(gap) || (negative && !shot && list.test(gap));
    end = hit.end;
    return { ...hit.item, exclude: negative };
  });
}

/** A model may mark a production direction as unavailable catalogue data.
 * Only release a pause if every word belongs to a supported direction. */
export function creativeDirectionOnly(phrase: string) {
  let rest = plain(phrase);
  for (const pattern of Object.values(terms)) rest = rest.replace(new RegExp(pattern, "g"), " ");
  rest = rest.replace(service, " ").replace(/\b\d{1,4}[ -]*(?:de )?(?:secunde?|seconds?|minutes?|minute|minut)\b/g, " ");
  return !rest.replace(/\b(?:in|intr-un|on|pe|de|cu|with|without|no|fara|sa|and|si|sau|or|the|un|a|o|doar|only)\b/g, "")
    .replace(/[\s.,!?-]/g, "");
}

/** Only explicit edits replace an inherited constraint. Conflicting
 * directions within the same request require clarification. */
export function mergeConstraints(previous: PitchConstraint[], request: string, initial: PitchConstraint[] = []): PitchConstraint[] | null {
  if (asksForAnother(request)) previous = initial;
  // “45 seconds instead of 30 seconds” gives a replacement, not two
  // competing durations. Preserve genuine conflicts for clarification.
  const text = plain(request);
  const times = durations(request);
  if (!times.length && previous.some((c) => c.kind === "duration") &&
      /\b(?:shorter|longer|mai scurt[ae]?|mai lung[ae]?)\b/.test(text)) return null;
  if (times.length === 2) {
    if (/\b(?:instead of|in loc de) \d/.test(text)) times.pop();
    else if (/\b(?:from|de la) \d.*\b(?:to|la) \d/.test(text)) times.shift();
  }
  const items = directions(request);
  // “From TikTok to Instagram” names an old destination as well.
  const platforms = items.filter((c) => c.kind === "platform");
  if (platforms.length === 2) {
    const [from, to] = platforms.map((c) => plain(c.name));
    if (new RegExp("\\b(?:from|de pe|de la) " + from + " (?:to|pe|la) " + to + "\\b").test(text)) {
      platforms[0].exclude = true;
    }
  }
  const changes = [...times, ...items];
  const unique: PitchConstraint[] = [...new Map(changes.map((c) => [JSON.stringify(c), c])).values()];
  const addsPlatform = unique.some((c) => c.kind === "platform" && !c.exclude &&
    new RegExp("\\b(?:add|also on|adauga|si pe) (?:si )?" + plain(c.name) + "\\b").test(text));
  const replacesPlatforms = !addsPlatform && unique.some((c) => c.kind === "platform" && !c.exclude);
  if (tone(request)) {
    previous = previous.filter(c => c.kind !== "note" || !tone(c.text));
    if (previous.filter(c => c.kind === "note").length < maxPitchNotes) {
      unique.push({ kind: "note", text: request.trim() });
    }
  }
  const keep = previous.filter((c) => {
    if (c.kind === "platform" && !c.exclude && replacesPlatforms) return false;
    return !unique.some((next) => next.kind === c.kind && key(c) === key(next));
  });
  const result = pitchConstraintsSchema.safeParse([...keep, ...unique]);
  return result.success ? result.data : null;
}
