import { isDeepStrictEqual } from "node:util";
import { creativeDirectionOnly, mergeConstraints } from "../../shared/pitchConstraints";
import { fixedIdea, outsideMusic, type Query, type QueryInput } from "../../shared/query";
import { plain } from "./interpretEvidence";

// Pitch revisions handle style, while a different format requires the
// Engine to rebuild the idea. Only recover a whole, format-only edit.
export function ideaFormatEdit(text: string): QueryInput["projectType"] {
  const format = text.replace(/[.?!]+$/, "").trim()
    .replace(/^(?:mai bine|mai degraba|in schimb|make it|instead|how about|switch to) /, "")
    .replace(/^(?:un|o|a|an) /, "").replace(/ instead$/, "");
  switch (format) {
    case "videoclip": case "videoclip muzical": case "music video": return "music_video";
    case "piesa": case "melodie": case "song": case "duet": return "song";
    case "concert": case "live show": return "live_show";
    case "emisiune": case "serie video": case "video series": return "video_series";
    case "film": case "movie": return "film";
    case "episod": case "episode": return "episode";
  }
}

/** Interpret chooses the intent and identifies participants. Only explicit
 * creative requirements in the team's words can become Pitch constraints. */
export function applyIdeaBrief(question: string, asked: QueryInput, fields: QueryInput, previous?: Query) {
  if (!fixedIdea(asked)) return;
  const text = plain(question);
  if (/\b(?:in afara de muzica|fara muzica|non[- ]musical|outside (?:of )?music|other than music|without music|no music)\b/.test(text)) {
    asked.nonMusic = true;
    if (!fields.projectType && asked.projectType && !outsideMusic(asked.projectType)) asked.projectType = null;
  } else if (previous?.nonMusic && (!fields.projectType || outsideMusic(fields.projectType))) asked.nonMusic = true;
  if (/\bduet\b/.test(text) && !fields.projectType && !asked.nonMusic) asked.projectType = "song";

  // "Live show" is a format, not a request for the platform named Live.
  const brief = question.replace(/\blive (?:show|concert)\b/gi, "");
  const constraints = mergeConstraints(previous?.ideaConstraints ?? [], brief);
  if (!constraints) {
    asked.unverified = [...new Set([...(asked.unverified ?? []), question])];
    if (previous?.ideaConstraints) asked.ideaConstraints = previous.ideaConstraints;
    return;
  }
  if (!constraints.length) return;
  asked.ideaConstraints = constraints;
  // Do not filter the cast by a requested distribution platform.
  if (fields.platforms?.length && !/\b(?:active on|followers|activ[ia]? pe|urmaritori)\b/.test(text)) {
    asked.platforms = fields.platforms.filter((name) =>
      !constraints.some((c) => c.kind === "platform" && plain(c.name) === name));
  }
  if (asked.unverified) asked.unverified = asked.unverified.filter((phrase) => {
    if (!creativeDirectionOnly(phrase)) return true;
    const items = mergeConstraints([], phrase);
    return !items?.length || !items.every((item) => constraints.some((c) => isDeepStrictEqual(item, c)));
  });
}
