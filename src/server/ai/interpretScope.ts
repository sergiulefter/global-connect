import { runEngine } from "../../engine/engine";
import { talentMentions, talentReferences } from "./interpretNames";
import type { ActiveData } from "../../shared/activeData";
import { NEAREST_MAX, type InterpretResult, type ScopeReason } from "../../shared/api";
import { platformSchema } from "../../shared/enums";
import { leaves, queryConditions } from "../../shared/condition";
import { fillQueryDefaults, findUnknownQueryIds, querySchema, type Query, type QueryInput } from "../../shared/query";
import { plain } from "./interpretEvidence";
import { words } from "./interpretSeries";

export const pausedQuery = (question: string) => fillQueryDefaults({ unverified: [question] });

export function refusal(question: string, reason?: ScopeReason, nearest: Query[] = []): InterpretResult {
  return {
    query: pausedQuery(question),
    warnings: [{ code: "out_of_scope", params: reason ? { reason } : {} }],
    ...(nearest.length > 0 && { nearest }),
  };
}

// Interpret sees a Query, never the displayed members or their order.
// A filter offered by the model cannot stand in for a member replacement.
function needsSelection(question: string) {
  const text = plain(question);
  return /\b(?:replace|swap|change|switch) (?:out )?(?:only )?(?:the )?(?:first|second|third|1st|2nd|3rd)(?: (?:guest|member|person|one))?(?=$|[,.!?;:]| (?:and|but|with|without|only|please)\b)/.test(text) ||
    /\b(?:schimba|inlocuieste)(?:-[lo])? (?:doar |numai )?(?:pe )?(?:ce[la] de[- ])?(?:primul|prima|al doilea|a doua|al treilea|a treia)(?: (?:invitat|invitata|membru|persoana))?(?=$|[,.!?;:]| (?:si|dar|cu|fara|te rog)\b)/.test(text);
}

// A reference to an earlier list can also end the question in Romanian.
export function followUpScope(question: string, current?: Query): ScopeReason | undefined {
  if (needsSelection(question)) return "selection";
  const text = words(question);
  if (!current && /^(?:in acelasi episod|in the same episode)$/.test(text)) return "missing_context";
  if (amongThem(text) && (!current || current.unverified.length || current.projectFacts)) return "missing_context";
}

export function amongThem(text: string) {
  return /\b(?:among them|dintre (?:ei|ele|acestia|acestea))\b/.test(text);
}

// Even mode refine can overwrite an entire condition. A factual follow-up
// cannot introduce a Talent who was outside the original set.
export function broadensFacts(previous: Query, next: Query, data: ActiveData, today: string) {
  if (previous.intent !== "facts" || previous.projectFacts || next.unverified.length) return false;
  if (next.intent !== "facts" || next.projectFacts) return true;
  const ids = new Set(runEngine(previous, data, today).facts?.map(f => f.talentId));
  return runEngine(next, data, today).facts?.some(f => !ids.has(f.talentId));
}

const DEMO_NEAREST: QueryInput[] = [
  { intent: "facts", resultType: "projects", projectFacts: { kind: "relationship", talentId: "tal_smiley", withTalentId: "tal_alex_velea" } },
  { anchorType: "project", anchorId: "prj_testul_poligraf", roles: ["guest"] },
  { anchorType: "talent", anchorId: "tal_delia", additionalTalentIds: ["tal_the_motans"], resultType: "ideas" },
];

function validNearest(inputs: QueryInput[], data: ActiveData, today: string): Query[] {
  const kept: Query[] = [];
  for (const input of inputs) {
    const parsed = querySchema.safeParse(fillQueryDefaults(input));
    if (!parsed.success || findUnknownQueryIds(parsed.data, data).length > 0) continue;
    const answer = runEngine(parsed.data, data, today);
    const projects = answer.projectFacts;
    const count = answer.opportunities.length + (answer.facts?.length ?? 0) + (projects?.credits.length ?? 0)
      + (projects?.via?.credits.length ?? 0) + (projects?.lineups.length ?? 0);
    if (count > 0) kept.push(parsed.data);
    if (kept.length >= NEAREST_MAX) break;
  }
  return kept;
}

/** Fixed valid fallback Queries with results for supported refusal reasons (`ai.md`, Out of scope). */
export function nearestQueries(question: string, reason: ScopeReason | undefined, data: ActiveData, today: string): Query[] {
  if (reason === "chat") return validNearest(DEMO_NEAREST, data, today);
  if (reason === "opponent_fit" || reason === "pair_fit") {
    const ids = [...talentMentions(question, data).ids];
    if (ids.length !== 2) return [];
    const [talentId, withTalentId] = ids;
    return validNearest([{ intent: "facts", resultType: "projects",
      projectFacts: { kind: "relationship", talentId, withTalentId } }], data, today);
  }
  if (reason === "price") {
    const ids = [...talentMentions(question, data).ids];
    if (ids.length !== 1) return [];
    const [talentId] = ids;
    return validNearest([
      { intent: "facts", condition: { history: { withTalentId: talentId } } },
      { intent: "facts", resultType: "projects", projectFacts: { kind: "songs", talentId } },
    ], data, today);
  }
  return [];
}

// Only two proper names, with no targeting or budget. Keep the original
// spelling for the warnings and leave qualified briefs to Interpret.
export function unknownCampaign(question: string, data: ActiveData) {
  const match = /^(?:cine (?:merge|se potriveste|s ar potrivi) (?:la|pentru) (?:o )?campanie (?:pentru )?(.+?)|who (?:fits|would fit|suits) (?:an? )?(.+?) campaign),? (?:fara|without|excluding) (.+?)$/.exec(words(question));
  if (!match) return;
  const brand = match[1] ?? match[2];
  const excluded = match[3];
  const names = question.match(/\p{Lu}[\p{L}-]*(?: +\p{Lu}[\p{L}-]*)*/gu) ?? [];
  const [subject, exclusion] = [brand, excluded].map(name => names.find(n => words(n) === name));
  if (!subject || !exclusion || brand === excluded || platformSchema.options.some(p => brand.split(" ").includes(p)) ||
      data.brands.some(b => words(b.name) === brand) || data.projects.some(p => words(p.title) === brand) ||
      data.audienceSegments.some(a => [a.nameRo, a.nameEn].some(n => words(n) === brand)) ||
      talentMentions(question, data).ids.size) return;
  const pause = refusal(question, "campaign_brief");
  for (const name of [subject, exclusion]) pause.warnings.push({ code: "unknown_name", params: { name } });
  return pause;
}

/** A new campaign casting request without brand, audience, platform, budget or other filter asks for one. */
export function bareCampaignBrief(query: Query, unknownNames: string[], unknownStart: string | null): boolean {
  return query.intent === "rank" &&
    query.projectType === "brand_campaign" &&
    query.anchorType === null &&
    query.audienceSegmentIds.length === 0 &&
    query.platforms.length === 0 &&
    query.budget === null &&
    query.genreIds.length === 0 &&
    query.skillIds.length === 0 &&
    query.divisionIds.length === 0 &&
    query.talentTypes.length === 0 &&
    query.roles.length === 0 &&
    query.energyLevels.length === 0 &&
    query.communicationStyles.length === 0 &&
    query.excludeTalentIds.length === 0 &&
    query.condition === null &&
    query.positions.length === 0 &&
    query.groupConditions.length === 0 &&
    query.roleSlots.length === 0 &&
    query.unverified.length === 0 &&
    query.includeExternal &&
    !query.differentDivisions &&
    unknownNames.length === 0 &&
    unknownStart === null;
}

export function mentionedTalents(text: string, data: ActiveData) {
  return talentMentions(text, data).ids;
}

/** Check the subject and direction independently of a well-formed model answer. */
export function checkScope(question: string, query: Query, data: ActiveData, previous?: Query) {
  // Project facts look back; their Talents are checked with the answer.
  if (query.projectFacts) return;
  const text = plain(question);
  const placement = /^(?:in ce proiecte?|pe ce proiecte?|unde (?:s-ar potrivi|[io]l? putem (?:pune|distribui))|(?:which|what) projects? (?:could|can|would|should)|where (?:would|could) .+ fit)\b/;
  const idea = /\b(?:ce proiect nou|idee de (?:proiect|show) nou|new (?:project|show) idea|what new project)\b/;
  const creative = /\b(?:propune(?:-mi)?|vreau|da-mi|creeaza|give me|create|suggest|pitch|new)\b.*\b(?:duet|song|music video|piesa|videoclip|emisiune|show idea)\b/.test(text);
  // A named cast in a creative brief cannot turn into a partner search.
  // Restrict this check to explicit lists so a history reference is never cast.
  const list = /\b(?:for|with|cu|pentru) ([^.!?]+?)(?:[.!?]|$)/.exec(text)?.[1];
  if ((creative || idea.test(text)) && list && !/\b(?:who|care|excluding|without|fara|except|dar|but|worked|colaborat)\b/.test(list)) {
    const cast = mentionedTalents(list, data);
    const fixed = [query.anchorId, ...query.additionalTalentIds];
    if (cast.size > 1 && (query.resultType !== "ideas" || [...cast].some((id) => !fixed.includes(id)))) {
      return refusal(question, "one_talent");
    }
  }
  if ((placement.test(text) && !idea.test(text) && query.resultType !== "projects") ||
      (idea.test(text) && query.resultType !== "ideas")) return refusal(question, "one_talent");
  if (query.resultType !== "projects" && query.resultType !== "ideas") return;
  const named = mentionedTalents(text, data);
  const fixed = [query.anchorId, ...query.additionalTalentIds];
  const known = talentReferences(question, data);
  const prior = previous?.anchorType === "talent" && previous.resultType === query.resultType
    ? [previous.anchorId!, ...previous.additionalTalentIds] : [];
  // A participant leaves only by name, or when the question names the whole new cast.
  const dropped = prior.filter((id) => !fixed.includes(id));
  const recast = fixed.length > 1 && fixed.every((id) => id && known.has(id));
  const sameSubject = query.resultType === "ideas" || prior.includes(query.anchorId!);
  if (prior.length > 1 && sameSubject && !recast && dropped.some((id) => !known.has(id))) return refusal(question, "one_talent");
  if (fixed.some((id) => !id || (!prior.includes(id) && !known.has(id)))) return refusal(question, "one_talent");
  const references = queryConditions(query).flatMap(leaves).flatMap((leaf) =>
    "history" in leaf ? leaf.history.withTalentId ?? [] : leaf.field === "talentId" ? leaf.value : []);
  if ([...named].some((id) => !fixed.includes(id) && !dropped.includes(id) && !references.includes(id) && !query.excludeTalentIds.includes(id))) {
    return refusal(question, "one_talent");
  }
}

// Apply the same content Skill regardless of the size of its current roster.
const topics = new Map([
  ["skl_auto_content", /^(?:masini|automobile|auto|cars|automobiles)$/],
  ["skl_sports_content", /^(?:sport|sports)$/],
  ["skl_gaming_content", /^(?:gaming|jocuri video|video games)$/],
  ["skl_beauty_content", /^(?:beauty|frumusete)$/],
  ["skl_fashion_content", /^(?:moda|fashion)$/],
  ["skl_lifestyle_content", /^lifestyle$/],
]);

export function podcastTopic(question: string, fields: QueryInput, data: ActiveData) {
  if (fields.intent === "facts" || fields.resultType !== "people") return;
  const text = words(question);
  const topic = /\b(?:la|pentru|for|on|in) (?:un|a) podcast (?:despre|about|on) (.+)$/.exec(text)?.[1];
  if (!topic || /\b(?:without|fara|except|nu|not)\b/.test(text)) return;
  const skill = data.skills.find(s => topics.get(s.id)?.test(topic));
  if (!skill) return;
  fields.skillIds = [...new Set([...(fields.skillIds ?? []), skill.id])];
  fields.projectType = "video_series";
  if (/\b(?:experienta|experience|previous|already|fost|deja)\b/.test(text)) return topic;
  fields.genreIds = fields.genreIds?.filter(id => id !== "gen_podcast_interview") ?? [];
  if (fields.anchorType === "genre" && fields.anchorId === "gen_podcast_interview") {
    delete fields.anchorId;
    delete fields.anchorType;
  }
  return topic;
}

/** Normalize equivalent simple filters. Leave refinements and nested conditions intact. */
export function normalizeCasting(question: string, fields: QueryInput) {
  if (fields.intent === "facts") return;
  // A prior appearance can be the selection criterion for a new campaign.
  // This format belongs to the planned work, never to the history filter.
  if (!fields.projectType && !fields.anchorType && fields.resultType === "people" &&
      /\b(?:for a new (?:brand )?campaign|pentru o (?:noua campanie|campanie noua))\b/.test(plain(question))) {
    fields.projectType = "brand_campaign";
  }
  const condition = fields.condition;
  if (condition && "field" in condition && condition.field !== "gender" && condition.field !== "external" && condition.field !== "talentId"
      && !fields[condition.field]?.length) {
    Object.assign(fields, { [condition.field]: [condition.value] });
    delete fields.condition;
  }
  if (fields.limit && fields.limit === fields.groupSize) {
    const text = plain(question);
    const size = /\b(?:two|three|doi|doua|trei|2|3) (?:people|guests|singers|actors|persoane|oameni|invitati|interpreti|actori)\b/;
    const count = /\b(?:top|grupuri|variante|optiuni|rezultate|groups|variants|options|results|teams|trios|pairs)\b/;
    if (size.test(text) && !count.test(text)) delete fields.limit;
  }
}

/** A valid id can still name the wrong collaborator. Use the same longest-name
 * resolution as Project placement and allow references carried by refinements. */
export function historyIdentityProblems(question: string, query: Query, data: ActiveData, previous?: Query) {
  const subjects = (q: Query) => queryConditions(q).flatMap(leaves).flatMap((leaf) =>
    "history" in leaf ? leaf.history.withTalentId ?? [] : leaf.field === "talentId" ? leaf.value : []);
  const ids = subjects(query);
  const text = plain(question);
  const partnerQuestion = query.intent === "facts" && !query.unverified.length &&
    /^(?:cu cine a (?:cantat|lansat|colaborat|lucrat)|who (?:did|has) .+ (?:sing|sung|released?|collaborated?|work(?:ed)?) (?:.+? )?with)\b/.test(text);
  if (!ids.length && !partnerQuestion) return [];
  const named = mentionedTalents(text, data);
  if (partnerQuestion && named.size === 1) {
    const partners = query.condition && leaves(query.condition).some((leaf) =>
      "history" in leaf && leaf.history.withTalentId && named.has(leaf.history.withTalentId));
    if (!partners) return ["condition: keep the named Talent as the collaborator in history.withTalentId"];
  }
  const known = talentReferences(question, data);
  if (previous) {
    for (const id of subjects(previous)) known.add(id);
    if (previous.anchorType === "talent" && previous.anchorId) known.add(previous.anchorId);
    for (const id of previous.additionalTalentIds) known.add(id);
  }
  return ids.filter((id) => !known.has(id)).map((id) =>
    `condition: ${id} is not a named Talent in this question or its current search. Check the names and use the exact ids from the lists.`);
}
