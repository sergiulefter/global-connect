import { runEngine } from "../../engine/engine";
import { namedTalents, talentMentions, talentReferences } from "./interpretNames";
import type { ActiveData } from "../../shared/activeData";
import { NEAREST_MAX, type InterpretResult, type ScopeReason } from "../../shared/api";
import { leaves, queryConditions } from "../../shared/condition";
import { fillQueryDefaults, findUnknownQueryIds, querySchema, type Query, type QueryInput } from "../../shared/query";
import { plain } from "./interpretEvidence";

export const pausedQuery = (question: string) => fillQueryDefaults({ unverified: [question] });

export function refusal(question: string, reason?: ScopeReason, nearest: Query[] = []): InterpretResult {
  return {
    query: pausedQuery(question),
    warnings: [{ code: "out_of_scope", params: reason ? { reason } : {} }],
    ...(nearest.length > 0 && { nearest }),
  };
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
    const count = answer.opportunities.length + (answer.facts?.length ?? 0) + (answer.projectFacts?.credits.length ?? 0);
    if (count > 0) kept.push(parsed.data);
    if (kept.length >= NEAREST_MAX) break;
  }
  return kept;
}

/** Fixed valid fallback Queries with results for supported refusal reasons (`ai.md`, Out of scope). */
export function nearestQueries(question: string, reason: ScopeReason | undefined, data: ActiveData, today: string): Query[] {
  if (reason === "chat") return validNearest(DEMO_NEAREST, data, today);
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

// Only a complete, bare list can skip the model. Leave periods, filters
// and references to other collaborators to the full interpretation.
export function namedPlacement(question: string, data: ActiveData): InterpretResult | undefined {
  const text = plain(question).replace(/[?!.]+$/, "").trim();
  const subject = /^(?:(?:in|pe) ce proiecte? (?:s-ar potrivi|ar merge|ar putea intra)|unde s-ar potrivi|(?:which|what) projects? (?:would|could) suit) (.+)$/.exec(text)?.[1]
    ?? /^(?:where would|(?:which|what) projects? (?:could|can|would)) (.+?) (?:fit|join)(?: together)?$/.exec(text)?.[1];
  if (!subject) return;
  const parts = subject.replace(/ (?:impreuna|together)$/, "").split(/\s*,\s*(?:(?:si|and) )?| (?:si|and|&) /);
  if (parts.length < 2) return;
  const ids = parts.map((part) => {
    const found = namedTalents(part, data);
    return found.length === 1 ? found[0].id : null;
  });
  if (ids.some((id) => !id)) {
    if (/\b(?:luna|anul|next|this|pentru|in|cu|fara|with|without|as|ca|for|care|who|from|din|buget|budget)\b|\d{4}/.test(subject)) return;
    return refusal(question, "one_talent");
  }
  const [anchorId, ...additionalTalentIds] = ids.filter((id) => id !== null);
  if (ids.length > 3 || new Set(ids).size !== ids.length) return refusal(question, "one_talent");
  const simultaneous = /\b(?:impreuna|together)\b/.test(text);
  return { query: fillQueryDefaults({ resultType: "projects", anchorType: "talent", anchorId, additionalTalentIds, simultaneous }), warnings: [] };
}

/** Only unambiguous tasks skip the model. A casting budget remains valid. */
export function outsideScope(question: string, data: ActiveData, today: string) {
  const text = plain(question);
  if (/^(?:vreau|caut|as vrea|i want|find me) (?:un proiect (?:cu|pentru)|a project (?:with|for)) [\p{L} '’-]+[.?!]*$/u.test(text)) {
    return refusal(question, "one_talent");
  }
  const price = /\b(?:cat costa|cat cere|(?:cat|care) (?:e|este) (?:pretul|onorariul|tariful)|how much (?:does|would|is)|what(?:'s| is) (?:the )?price)\b/;
  const plan = /\b(?:(?:campaign|marketing) plan|plan (?:de |pentru o )?(?:campanie|marketing))\b/;
  const popularity = /\b(?:most popular|most followers|(?:cel|cea) mai popular[a]?|cei mai multi urmaritori)\b/;
  const conversation = /^(?:(?:salut|buna|hello|hi|hey)[!,.? ]*)?(?:ce (?:mai faci|poti (?:sa )?faci)|what can you do|how are you)?[!,.? ]*$/;
  const reason: ScopeReason | undefined = price.test(text) ? "price"
    : plan.test(text) ? "plan"
    : popularity.test(text) ? "popularity"
    : conversation.test(text) && /[a-z]/.test(text) ? "chat"
    : undefined;
  if (reason) return refusal(question, reason, nearestQueries(question, reason, data, today));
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

/** Explicit participation applies to the whole lineup, including a short
 * refinement where the Project and members only occur in the prior Query. */
export function projectParticipation(question: string, fields: QueryInput, previous?: Query) {
  const anchor = fields.anchorType === undefined ? previous?.anchorType : fields.anchorType;
  const result = fields.resultType ?? previous?.resultType;
  if ((fields.intent ?? previous?.intent) === "facts" || (anchor !== "project" && result !== "projects")) return;
  const text = plain(question);
  // “Worked together” describes history. Only a separate request to appear
  // together should constrain openings.
  const casting = text.replace(/\b(?:worked|collaborated|performed|appeared|sung|played|lucrat|colaborat|cantat|aparut|jucat) (?:before )?(?:together|impreuna)\b/g, "");
  const separate = /\b(?:separat|separately|episoade (?:diferite|separate)|(?:different|separate) episodes|nu (?:in acelasi episod|impreuna)|not (?:together|in the same episode))\b/.test(text);
  const together = /\b(?:acelasi episod|aceeasi emisiune|in acelasi timp|simultan|impreuna|same episode|same time|simultaneously|together)\b/.test(casting);
  if (separate) fields.simultaneous = false;
  else if (together) fields.simultaneous = true;
  else if (casting !== text && !previous?.simultaneous) fields.simultaneous = false;
  if (anchor !== "project" || fields.positions?.length || fields.roleSlots?.length) return;
  if (/\b(?:trio|at least|at most|cel putin|cel mult|minimum|maximum|exactly|exact)\b/.test(text)) return;
  const guests = /\b(doi|trei|two|three|[23]) (?:invitati|guests)\b/.exec(text);
  if (guests && !/\b(?:optiuni|variante|options|alternatives|pairs|perechi)\b/.test(text)) {
    const size = ["trei", "three", "3"].includes(guests[1]) ? 3 : 2;
    if (!fields.roles?.length) fields.roles = ["guest"];
    if (separate) {
      fields.resultType = "people";
      fields.limit ??= size;
    } else {
      fields.resultType = "groups";
      fields.groupSize = size;
    }
  }
}

/** Normalize equivalent simple filters. Leave refinements and nested conditions intact. */
export function normalizeCasting(question: string, fields: QueryInput) {
  if (fields.intent === "facts") return;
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
