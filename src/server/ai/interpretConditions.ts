import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { idSchema, platformSchema } from "../../shared/enums";
import { missingCampaignHistory } from "../../engine/conditions";
import { indexData, type DataIndex } from "../../engine/indexData";
import type { ActiveData } from "../../shared/activeData";
import { leaves, realitySkill, type Condition } from "../../shared/condition";
import type { QueryInput } from "../../shared/query";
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
    return "and" in node ? { ...node, and: kept } : { or: kept };
  }
  return node;
}

// A missing profile Skill cannot establish that someone never appeared in
// a campaign. Check explicit past participation even if the model drops
// the history test entirely. Experience and new casting briefs stay separate.
export function campaignCreditsMissing(text: string, data: ActiveData, today?: string) {
  if (!today || !/\b(?:participat|aparut|participated|appeared|featured|taken part|took part) (?:niciodata |ever )?(?:in|la|intr-o|on) (?:(?:o|vreo|nicio|a|an|any|the|ad|advertising|brand|publicitara) ){0,3}(?:campani[ei]|campaigns?)\b/.test(text)) return false;
  return !indexData(data, today).campaignIds.length;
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
    if (today && (h.brandId || h.types?.includes("brand_campaign"))) {
      index ??= indexData(data, today);
      if (missingCampaignHistory(leaf, index)) {
        campaign = true;
        blocked.add(leaf);
      }
    }
  }
  return { condition: omit(condition, blocked), names: [...names], campaign };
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

const experience = { history: { skillIds: [realitySkill] } };
const factFilters = z.looseObject({
  intent: z.literal("facts"), condition: z.unknown(), skillIds: z.array(idSchema).optional(),
  platforms: z.array(platformSchema).optional(),
});
const conjunction = z.strictObject({ sameProject: z.literal(true).optional(), and: z.array(z.unknown()).min(1).max(63) });
const platform = z.strictObject({ field: z.literal("platforms"), value: platformSchema });

// Adventure reality experience is recorded as a Skill. The model sometimes
// wraps that Skill alone in history. Only lift a mandatory, unqualified
// criterion. A date, a count or a particular credit needs actual history.
export function realityExperience(answer: unknown, text: string) {
  const participation = /\b(?:(?:fost|participat|aparut|experienta) (?:intr-un|in|la) (?:un )?concurs(?:uri)? reality de aventura|(?:been on|appeared on|competed in|participated in) an adventure reality (?:show|competition)|adventure reality (?:competition )?experience)\b/;
  if (!participation.test(text) ||
      /\d|\b(?:nu|n-a|niciodata|fara|never|not|without|hasn't|haven't|exactly|exact|at least|at most|cel putin|cel mult|last|anul|twice|doua|two|three|trei)\b/.test(text)) return answer;
  const parsed = factFilters.safeParse(answer);
  if (!parsed.success || parsed.data.mode === "refine") return answer;
  const fields = parsed.data;
  const group = conjunction.safeParse(fields.condition);
  const items = group.success ? group.data.and : [fields.condition];
  const rest = items.filter(item => !isDeepStrictEqual(item, experience));
  if (rest.length === items.length) return answer;
  fields.skillIds = [...new Set([...(fields.skillIds ?? []), realitySkill])];
  // Platform lists mean OR. Never merge two independently required platforms.
  const single = rest.length === 1 && platform.safeParse(rest[0]);
  if (single && single.success && !fields.platforms?.length) {
    fields.platforms = [single.data.value];
    fields.condition = null;
  } else {
    fields.condition = rest.length ? { ...(group.success && group.data), and: rest } : null;
  }
  return fields;
}

const podcastGenre = "gen_podcast_interview";

export function podcastRoots(data: ActiveData) {
  const tagged = new Set(data.projectGenres.filter((g) => g.genreId === podcastGenre).map((g) => g.projectId));
  const parents = new Map(data.projects.map((p) => [p.id, p.parentId]));
  const under = (id: string | null | undefined): boolean => !!id && (tagged.has(id) || under(parents.get(id)));
  return [...tagged].filter((id) => parents.has(id) && !under(parents.get(id))).sort();
}

/**
 * The model writes "on a podcast" as the podcast Genre inside a history test,
 * which has no such field (ai.md, checks before presenting a search). The
 * podcasts of the catalogue take its place, each with everything under it.
 * A Project named next to the Genre is already the podcast.
 */
export function podcastHistory(answer: unknown, data: ActiveData): unknown {
  const podcasts = podcastRoots(data);
  return JSON.parse(JSON.stringify(answer ?? null), (_, node) => {
    const history = node?.history;
    if (!isDeepStrictEqual(history?.genreIds, [podcastGenre])) return node;
    const rest = { ...history };
    delete rest.genreIds;
    if (rest.projectId) return { history: rest };
    const { min = 1, max } = rest;
    for (const key of ["types", "scope", "min", "max"]) delete rest[key];
    const absent = max === 0;
    if (!podcasts.length || (!absent && (min !== 1 || max !== undefined))) return node;
    const any = { or: podcasts.map((projectId) => ({ history: { ...rest, projectId, scope: "tree" } })) };
    return absent ? { not: any } : any;
  });
}
