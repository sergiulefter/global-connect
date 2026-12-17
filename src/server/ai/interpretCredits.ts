import type { ActiveData } from "../../shared/activeData";
import { leaves, type Condition, type HistoryFilter } from "../../shared/condition";
import type { Query, QueryInput } from "../../shared/query";
import { mentionedTalents } from "./interpretScope";

// Only a positive shared performance implies the two vocal roles.
// A generic collaboration or a music credit may legitimately include crew.
export function performancePartner(text: string, data: ActiveData) {
  if (!/\b(?:pies\w*|melodi\w*|songs?|tracks?|music videos?|videoclip\w*)\b/.test(text) ||
      /\b(?:nu au?|n-au?|never|not|without|fara sa|producator|producer|director|regizor)\b/.test(text)) return;
  const performance = /\b(?:au? (?:(?:mai|deja) )?(?:cantat|interpretat|lansat)|sang|sung|performed|recorded|released)\b/.exec(text);
  if (!performance) return;
  const partner = /\b(?:cu|alaturi de|with) (.+)/.exec(text.slice(performance.index));
  if (!partner) return;
  const ids = mentionedTalents(partner[1], data);
  if (ids.size === 1) return [...ids][0];
}

function mandatoryCredits(c: Condition): HistoryFilter[] {
  if ("and" in c) return c.and.flatMap(mandatoryCredits);
  return "history" in c ? [c.history] : [];
}

function musicOnly(h: HistoryFilter) {
  return h.types?.every((type) => type === "song" || type === "music_video");
}

export function historicalCredits(text: string, fields: QueryInput, partner?: string) {
  musicCredits(text, fields);
  const c = fields.condition;
  if (!c) return;
  if ("history" in c && c.history.types?.length === 1 && c.history.types[0] === "film" &&
      !c.history.roles && filmAppearance(text)) {
    c.history.roles = ["lead", "featured"];
  }
  // Fill a single unambiguous requirement. Never attach a partner to a
  // separate credit, an alternative or an exclusion.
  const music = mandatoryCredits(c).filter(musicOnly);
  const candidates = music.length > 1 && partner ? music.filter((h) => h.withTalentId === partner) : music;
  if (candidates.length !== 1) return;
  const [h] = candidates;
  if (/\b(?:credite? muzical[ae]?|music(?:al)? credits?)\b/.test(text) &&
      !/\b(?:activ\w*|in curs|ongoing|in progress)\b/.test(text)) h.status ??= "finished";
  if (!partner || (h.withTalentId && h.withTalentId !== partner)) return;
  h.withTalentId = partner;
  h.status ??= "finished";
  // A lead-only filter loses featured performers on the very same recording.
  const specific = /\b(?:principal\w*|lead|featured|featuring|invitat\w*)\b/.test(text);
  for (const key of ["roles", "withRoles"] as const) {
    if (!h[key] || (!specific && h[key].every((r) => r === "lead" || r === "featured"))) {
      h[key] = ["lead", "featured"];
    }
  }
  if (h.min === 1 && h.max === undefined) delete h.min;
  // The credit already proves direct work. A separate collaboration rule
  // would also affect group members unrelated to this performance.
  if (fields.anchorType === "talent" && fields.anchorId === h.withTalentId &&
      (!fields.resultType || fields.resultType === "people") && fields.collaboration === "worked_before") {
    delete fields.collaboration;
  }
}

function filmAppearance(text: string) {
  return /\b(?:aparut|jucat|appeared|acted|starred) (?:in |intr-un )(?:a |the )?(?:film\w*|movies?)\b/.test(text);
}

// Matching a single leaf under NOT or an unrelated OR does not establish
// that every person returned by the Engine must have performed with the partner.
function requiresPerformance(c: Condition, partner: string, alternatives: boolean): boolean {
  const hasCredit = (part: Condition) => requiresPerformance(part, partner, alternatives);
  if ("and" in c) return c.and.some(hasCredit);
  if ("or" in c) return alternatives ? c.or.some(hasCredit) : c.or.every(hasCredit);
  if (!("history" in c)) return false;
  const h = c.history;
  const minimum = h.min ?? (h.max === undefined ? 1 : 0);
  return minimum > 0 && h.withTalentId === partner && h.status === "finished" && !!musicOnly(h) &&
    [h.roles, h.withRoles].every((roles) => roles?.every((r) => r === "lead" || r === "featured"));
}

export function historyProblems(text: string, q: Query, partner?: string) {
  const parts = q.condition ? leaves(q.condition) : [];
  const histories = parts.flatMap((part) => "history" in part ? [part.history] : []);
  if (q.resultType === "people" && partner &&
      (!q.condition || !requiresPerformance(q.condition, partner, /\b(?:or|sau)\b/.test(text)))) {
    return ["history: require the two performance roles using roles and withRoles on the same finished musical credit"];
  }
  if (filmAppearance(text) && histories.some((h) => h.types?.includes("film") && (!h.roles || h.roles.some((r) => r === "director" || r === "producer")))) {
    return ["history.roles: require cast roles for a film appearance, not crew"];
  }
  const reality = q.skillIds.includes("skl_reality_race") || parts.some((c) =>
    "field" in c && c.field === "skillIds" && c.value === "skl_reality_race");
  if (reality && /\b(?:reality|aventura|adventure)\b/.test(text) && !/\b(?:serie|serial|emisiune|series|show)\b/.test(text) &&
      histories.some((h) => h.types?.length === 1 && h.types[0] === "video_series" &&
        Object.keys(h).every((key) => key === "types" || (key === "min" && h.min === 1)))) {
    return ["condition: adventure reality experience is a Skill. Remove the unrelated video_series history requirement"];
  }
  return [];
}

/** Actual music credits live on Projects. A profile skill cannot establish
 * billing, and a production credit does not establish a vocal performance. */
function musicCredits(text: string, fields: QueryInput) {
  if (fields.intent !== "facts") return;
  const condition = fields.condition;
  const song = /\b(?:piesa|piese|piesele|melodie|melodii|songs?|tracks?)\b/.test(text);
  const video = /\b(?:videoclip\w*|music videos?)\b/.test(text);
  if (!song && !video) return;
  const featured = /\b(?:credit(?:ul)? (?:de )?featured|featured credit|credited as (?:a )?featured)\b/.test(text);
  const skill = "skl_music_feature_credit";
  const tag = condition && "field" in condition && condition.field === "skillIds" && condition.value === skill;
  if (featured && (tag || (!condition && fields.skillIds?.includes(skill)))) {
    if (fields.skillIds) fields.skillIds = fields.skillIds.filter((id) => id !== skill);
    const credit: Condition = { history: { roles: ["featured"], types: song && video ? ["song", "music_video"] : song ? ["song"] : ["music_video"] } };
    fields.condition = /\b(?:nu a avut|n-a avut|never|was not|wasn't|without)\b/.test(text) ? { not: credit } : credit;
    return;
  }
  if (!condition || !("history" in condition)) return;
  const h = condition.history;
  if (!h.withTalentId || !h.types?.every((type) => type === "song" || type === "music_video")) return;
  if (/\b(?:cu cine a (?:cantat|lansat)|who (?:did|has) .+ (?:sing|sung|released?) (?:.+? )?with)\b/.test(text)) {
    h.roles ??= ["lead", "featured"];
    h.withRoles ??= ["lead", "featured"];
  }
}
