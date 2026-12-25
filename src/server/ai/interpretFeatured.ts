import type { Condition, HistoryFilter } from "../../shared/condition";
import type { QueryInput } from "../../shared/query";

const tag = "skl_music_feature_credit";
const music = (type: string) => type === "song" || type === "music_video";

// The catalogue also contains a profile Skill named "Featured credit on
// a song or music video". Keep an explicit request for that label intact.
function formats(text: string): HistoryFilter["types"] {
  if (!/\b(?:featured|featuring|feat)\b/.test(text) ||
      /\b(?:skills?|profile?|competent\w*|eticheta|experienta in domeniul|lead|principal\w*)\b/.test(text)) return;
  const song = /\b(?:piesa|piese|piesele|melodie|melodii|songs?|tracks?)\b/.test(text);
  const video = /\b(?:videoclip(?:uri)?|music videos?)\b/.test(text);
  if (song && video) {
    // Two separate requirements may have distinct dates, Roles or counts.
    if (!/\b(?:sau|or)\b/.test(text)) return;
    return ["song", "music_video"];
  }
  if (song) return ["song"];
  if (video) return ["music_video"];
}

export function featuredCredit(text: string, fields: QueryInput, previous?: QueryInput) {
  if ((fields.intent ?? previous?.intent) !== "facts" || fields.projectFacts) return;
  const types = formats(text);
  if (!types) return;
  const absent = /\b(?:no featured credits?|never (?:been )?(?:credited as )?featured|nu au? (?:avut credit featured|fost featuring)|fara credit featured)\b/.test(text);
  const credit = (negated = false): Condition => ({
    history: { types, roles: ["featured"], ...(absent && !negated && { max: 0 }) },
  });
  function transform(c: Condition, negated = false): Condition {
    if ("and" in c) return { ...c, and: c.and.map(part => transform(part, negated)) };
    if ("or" in c) return { or: c.or.map(part => transform(part, negated)) };
    if ("not" in c) return { not: transform(c.not, !negated) };
    if ("field" in c && ((c.field === "skillIds" && c.value === tag) ||
        (c.field === "roles" && c.value === "featured"))) return credit(negated);
    return c;
  }
  const listed = fields.skillIds?.includes(tag) || fields.roles?.includes("featured");
  if (fields.skillIds?.includes(tag)) fields.skillIds = fields.skillIds.filter(id => id !== tag);
  if (fields.roles?.includes("featured")) fields.roles = fields.roles.filter(role => role !== "featured");

  const h = fields.condition && "history" in fields.condition ? fields.condition.history : undefined;
  // When the model split the label and the date or collaborator, require
  // them on the same credit. Never change an unrelated film or crew test.
  if (h && (!h.types || h.types.every(music)) && (!h.roles || h.roles.includes("featured")) &&
      (listed || h.roles?.includes("featured") || (h.types && /\b(?:credit\w*|featuring)\b/.test(text)))) {
    h.roles = ["featured"];
    h.types = types;
    if (absent && h.max === undefined && (h.min ?? 1) === 1) {
      delete h.min;
      h.max = 0;
    }
  } else if (listed) {
    fields.condition = fields.condition ? { and: [fields.condition, credit()] } : credit();
  }
  if (fields.condition) fields.condition = transform(fields.condition);
}
