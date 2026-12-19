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
    /\b(?:recommend|recomanda|recomanzi|find|gaseste|who|cine|cineva|someone|somebody)\b/.test(text);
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
      if (key === "from" || key === "to" || key === "min" || Array.isArray(value)) return true;
      const prior = old[key as keyof typeof old];
      return prior === undefined || value === prior;
    });
    if (compatible && old.max === undefined && next.max === undefined && next.min !== 0) {
      const history = { ...old, ...next };
      if (old.min !== undefined && next.min !== undefined) history.min = Math.max(old.min, next.min);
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

// An example about internal programmes can leak an internal-only filter
// into an unrestricted roster. Only normalize a complete, bare title so
// explicit qualifiers and inherited filters cannot be lost.
export function programmeRoster(text: string, fields: QueryInput, data: ActiveData) {
  if (fields.intent !== "facts" || !fields.condition || !("history" in fields.condition)) return;
  const h = fields.condition.history;
  const subject = /^(?:cine (?:apare|a aparut|a participat|a fost) (?:in|la) (?:programele|subproiectele|emisiunile)(?: (?:din|de la))? (.+)|who (?:appears?|appeared|participated|has appeared) (?:in|on) (?:the )?(.+?) (?:programmes?|programs?|subprojects?|shows?))$/
    .exec(text.replace(/[?.!]+$/, "").trim());
  if (!subject) return;
  const matches = data.projects.filter((p) => plain(p.title) === (subject[1] ?? subject[2]));
  if (matches.length !== 1 || h.projectId !== matches[0].id) return;
  fields.includeExternal = true;
  h.scope = "descendants";
  if (h.min === 1 && h.max === undefined) delete h.min;
}

// A list of Skills can arrive as either list filters or a condition.
// "Who is skilled in ..." asks for evidence unless it requests a ranking.
export function skillQuestion(text: string, fields: QueryInput) {
  if (fields.resultType !== "people" || fields.anchorType || fields.projectType || fields.budget != null ||
      fields.periodStart || fields.periodEnd || fields.groupSize || fields.limit != null) return false;
  if (!/^(?:acum |now )?(?:cine (?:se pricepe la|are experienta)|who (?:is skilled in|has [^?!.]*\bexperience))\b/.test(text)) return false;
  if (/\b(?:recomand\w*|recommend\w*|potrivit\w*|suggest\w*|pentru|for|top|best|better|most|mai|fit|ideal\w*|rank\w*)\b/.test(text)) return false;
  const criteria = fields.condition ? leaves(fields.condition) : [];
  return (!!fields.skillIds?.length || criteria.length > 0) &&
    criteria.every((c) => "field" in c && c.field === "skillIds");
}

// When the subject changes from historical credits to a new experience
// question, the previous collaborator can leak into the model's conditions.
export function newExperienceQuestion(question: string, current: Query) {
  if (current.intent !== "facts" || !current.condition ||
      !leaves(current.condition).some((c) => "history" in c)) return false;
  const text = plain(question).replace(/[?.!]+$/, "");
  if (!/^(?:acum cine are experienta (?:in|cu) .+|now who has .+ experience(?: (?:with|in) .+)?)$/.test(text)) return false;
  return !/\b(?:also|too|else|their|them|these|those|this|that|there|among|same|list|still|both of|previous|dintre|lista|ei|ele|acest\w*|acel\w*|asta|acolo|mai|tot|impreuna|anterior\w*)\b/.test(text);
}

const never = String.raw`(?:n-(?:a|au|am)|nu (?:a|au|apar|apare)|niciodata|never|(?:has|have) not|(?:has|have)n't)`;
const sameClause = String.raw`(?:(?!\b(?:si|dar|and|but|care|cine|who|that)\b|[,.;!?]).)*`;
const neverInPodcast = new RegExp(String.raw`\b${never}\b${sameClause}\bpodcast|\bpodcast\w*\b${sameClause}\b(?:niciodata|never)\b`);

const podcastGenre = "gen_podcast_interview";
const asksNeverInPodcast = (text: string) => neverInPodcast.test(text) && !/\b(?:impreuna|together)\b/.test(text);

/** The model may write the podcast Genre inside the history test, which has no such field. `podcastAbsence` expresses it. */
export function withoutPodcastGenre(question: string, answer: unknown): unknown {
  if (!asksNeverInPodcast(plain(question))) return answer;
  return JSON.parse(JSON.stringify(answer, (key, value) => {
    if (key !== "history" || !isDeepStrictEqual(value?.genreIds, [podcastGenre])) return value;
    return { ...value, genreIds: undefined };
  }));
}

/**
 * "Never in a podcast" (ai.md, checks before presenting a search): no credit
 * of any Role on a podcast or under one. A history test has no Genre, so the
 * podcasts of the catalogue are written out. Changes the conditions in place.
 * @returns Whether the question asks for it, and whether an answer could hold it.
 */
export function podcastAbsence(question: string, fields: QueryInput, data: ActiveData): "none" | "applied" | "unclear" {
  const text = plain(question);
  if (!asksNeverInPodcast(text)) return "none";
  const byId = new Map(data.projects.map((p) => [p.id, p]));
  const tagged = new Set(data.projectGenres.filter((g) => g.genreId === podcastGenre).map((g) => g.projectId));
  const underTagged = (id: string | null | undefined): boolean => !!id && (tagged.has(id) || underTagged(byId.get(id)?.parentId));
  const podcasts = [...tagged].filter((id) => byId.has(id) && !underTagged(byId.get(id)!.parentId)).sort();
  const askedRole = /\b(?:invitat\w*|guests?|gazd\w*|prezentat\w*|host\w*)\b/.test(text);
  let applied = false;
  let named = false;
  function rewrite(node: Condition, negated: boolean): Condition {
    if ("not" in node) return { not: rewrite(node.not, !negated) };
    if ("and" in node) return { and: node.and.map((c) => rewrite(c, negated)) };
    if ("or" in node) return { or: node.or.map((c) => rewrite(c, negated)) };
    if (!("history" in node)) return node;
    const { min, max, types, roles, ...rest } = node.history;
    const absent = negated ? max === undefined && (min ?? 1) === 1 : max === 0;
    if (!absent) return node;
    // A named podcast already has its own Project.
    if (rest.projectId && /podcast/.test(plain(byId.get(rest.projectId)?.title ?? ""))) named = true;
    if (rest.projectId || rest.withTalentId || rest.brandId || !podcasts.length ||
        types?.some((type) => type !== "episode" && type !== "video_series")) return node;
    applied = true;
    const any: Condition = { or: podcasts.map((projectId) => (
      { history: { ...rest, projectId, scope: "tree", ...(askedRole && roles && { roles }) } })) };
    return negated ? any : { not: any };
  }
  if (fields.condition) fields.condition = rewrite(fields.condition, false);
  if (fields.positions) fields.positions = fields.positions.map((c) => rewrite(c, false));
  if (fields.groupConditions) fields.groupConditions = fields.groupConditions.map((r) => ({ ...r, condition: rewrite(r.condition, false) }));
  return applied ? "applied" : named ? "none" : "unclear";
}
