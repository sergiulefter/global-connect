import { isDeepStrictEqual } from "node:util";
import { missingCampaignHistory } from "../../engine/conditions";
import { indexData, type DataIndex } from "../../engine/indexData";
import type { ActiveData } from "../../shared/activeData";
import { leaves, type Condition } from "../../shared/condition";
import type { Query, QueryInput } from "../../shared/query";
import { plain } from "./interpretEvidence";

/** Interpret knows whether this is a casting request. The manual Query
 * default of a pair still applies to an empty search and group constraints. */
export function individualCasting(question: string, fields: QueryInput) {
  if (fields.resultType === "ideas" || fields.resultType === "projects" || fields.anchorType || fields.intent === "facts" || fields.positions?.length || fields.roleSlots?.length || fields.groupConditions?.length ||
      fields.differentDivisions || fields.groupSize || (fields.collaboration && fields.collaboration !== "any")) return false;
  const text = plain(question).replace(/\b(?:din grup|from (?:the |our )?group)\b/g, "");
  if (/\b(?:groups?|teams?|duos?|trios?|pairs?|together|grupuri|grup|echip[ae]|duet|perech[ei]|impreuna)\b/.test(text)) return false;
  if (/\b(?:two|three|doi|doua|trei|2|3) (?:people|singers|guests|persoane|oameni|interpreti|invitati)\b/.test(text)) return false;
  if (fields.resultType === "groups" && !fields.talentTypes?.length) return false;
  return fields.intent === "rank" || !!fields.talentTypes?.length || !!fields.condition ||
    /\b(?:recommend|recomanda|recomanzi|find|gaseste|who|cine)\b/.test(text);
}

/** Removing a blocked test must also remove empty groups and their negations.
 * An unaffected subtree keeps its exact shape, including one-element lists. */
function omit(node: Condition, blocked: Set<Condition>): Condition | null {
  if (blocked.has(node)) return null;
  if ("not" in node) {
    const child = omit(node.not, blocked);
    return child === node.not ? node : child && { not: child };
  }
  if ("and" in node || "or" in node) {
    const children = "and" in node ? node.and : node.or;
    const kept = children.map((child) => omit(child, blocked)).filter((c) => c !== null);
    if (children.length === kept.length && kept.every((child, i) => child === children[i])) return node;
    if (kept.length <= 1) return kept[0] ?? null;
    return "and" in node ? { and: kept } : { or: kept };
  }
  return node;
}

/** Only normalize the condition written this turn. Unknown references are
 * returned for the same question and catalogue checks as unknownNames. */
export function separateHistory(
  condition: Condition, data: ActiveData, today: string | undefined,
) {
  const blocked = new Set<Condition>();
  const names = new Set<string>();
  let campaign = false;
  let index: DataIndex | undefined;
  for (const leaf of leaves(condition)) {
    if (!("history" in leaf)) continue;
    const h = leaf.history;
    const refs = [[h.brandId, data.brands], [h.projectId, data.projects], [h.withTalentId, data.talents]] as const;
    for (const [id, rows] of refs) {
      if (id && !rows.some((row) => row.id === id)) {
        names.add(id);
        blocked.add(leaf);
      }
    }
    if (blocked.has(leaf)) continue;
    if (today && h.projectId && (h.brandId || h.types?.includes("brand_campaign"))) {
      index ??= indexData(data, today);
      if (missingCampaignHistory(leaf, index)) {
        campaign = true;
        blocked.add(leaf);
      }
    }
  }
  return { condition: omit(condition, blocked), names: [...names], campaign };
}

/** Explicit subsets may further restrict an OR filter but never clear it.
 * Skills and exclusions are cumulative, so every old item must remain. */
export function widensSubset(before: Query, after: Query) {
  if (after.intent !== "facts" || (!before.includeExternal && after.includeExternal)) return true;
  for (const key of ["excludeTalentIds", "skillIds", "unverified"] as const) {
    if (before[key].some((id) => !after[key].includes(id))) return true;
  }
  for (const key of ["talentTypes", "divisionIds", "genreIds", "audienceSegmentIds",
    "roles", "platforms", "energyLevels", "communicationStyles"] as const) {
    const allowed = new Set<string>(before[key]);
    if (allowed.size && (!after[key].length || after[key].some((id) => !allowed.has(id)))) return true;
  }
  return false;
}

function intersection<T>(previous: T[], next: T[]) {
  return previous.filter((item) => next.includes(item));
}

/** "Among them" restricts the previous result. A period on a single credit
 * must qualify that same credit, not a second, unrelated collaboration. */
export function narrowHistory(question: string, before: Condition, after: Condition): Condition {
  const repeats = (part: Condition) => isDeepStrictEqual(part, before);
  if (repeats(after)) return after;
  const repeated = "and" in after && after.and.some(repeats);
  const added = repeated && after.and.length === 2 ? after.and.find((part) => !repeats(part)) : after;
  const text = plain(question);
  if ("history" in before && added && "history" in added &&
      (added.history.from || added.history.to) &&
      /\b(?:dupa|inainte|incepand|din|intre|after|before|since|between|from|in)\b/.test(text) &&
      !/\b(?:also|another|other|separately|independently|separat|alta|alte|alt|a mai|a lansat si)\b/.test(text)) {
    const old = before.history;
    const next = added.history;
    const compatible = Object.entries(next).every(([key, value]) => {
      if (key === "from" || key === "to" || Array.isArray(value)) return true;
      const prior = old[key as keyof typeof old];
      return prior === undefined || value === prior;
    });
    if (compatible && old.max === undefined && next.max === undefined && next.min !== 0) {
      const history = { ...old, ...next };
      if (old.types && next.types) history.types = intersection(old.types, next.types);
      if (old.roles && next.roles) history.roles = intersection(old.roles, next.roles);
      if (old.withRoles && next.withRoles) history.withRoles = intersection(old.withRoles, next.withRoles);
      if (old.from && next.from && next.from < old.from) history.from = old.from;
      if (old.to && next.to && next.to > old.to) history.to = old.to;
      if (![history.types, history.roles, history.withRoles].some((list) => list?.length === 0)) return { history };
    }
  }
  return repeated ? after : { and: [before, after] };
}

/** Actual music credits live on Projects. A profile skill cannot establish
 * billing, and a production credit does not establish a vocal performance. */
export function musicCredits(question: string, fields: QueryInput) {
  if (fields.intent !== "facts") return;
  const text = plain(question);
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
