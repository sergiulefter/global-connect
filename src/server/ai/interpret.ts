import { filmCriteria } from "./interpretFilm";
import { excludeFromSearch } from "./interpretExclusions";
import { talentMentions } from "./interpretNames";
import { pairQuestion } from "./interpretPairs";
import { projectFactQuestion } from "./interpretProjectFacts";
import { splitPreference } from "./interpretPreference";
import { episodeGuestRole, episodeQuestion } from "./interpretEpisodes";
import { applyIdeaBrief } from "./interpretIdeas";
import { z } from "zod";
import { queryConditions, leaves, type Condition } from "../../shared/condition";
import type { ActiveData } from "../../shared/activeData";
import { scopeReasonSchema, type InterpretResult, type ScopeReason } from "../../shared/api";
import { type QueryInput as QueryFields, fillQueryDefaults, findUnknownQueryIds, queryInputSchema, querySchema, type Query } from "../../shared/query";
import { historicalCredits, historyProblems, performancePartner } from "./interpretCredits";
import { individualCasting, narrowHistory, newExperienceQuestion, programmeRoster, separateHistory, skillQuestion, widensSubset } from "./interpretConditions";
import type { InterpretCache } from "./interpretCache";
import {
  hasWords, missingNibiruCampaign, plain, requiredNames, standaloneCampaign, unknownNameProblems, unknownStartProblems,
} from "./interpretEvidence";
import { checkScope, historyIdentityProblems, namedPlacement, normalizeCasting, projectParticipation, outsideScope, pausedQuery, refusal } from "./interpretScope";
import { countedStatus } from "./interpretGroups";
import { constraintProblems, sameEpisodeLimit, unsupportedRequest } from "./interpretSafeguards";
import { interpretSystemMessage } from "./interpretPrompt";
import type { callModel } from "./modelClient";

// Job 1, Interpret (docs/01-architecture/ai.md): a question in, one Query
// out. The model only fills in fields; whether they make a Query is decided
// here, and the Engine alone chooses Talents.

/** The reasons the model may give for a question it cannot turn into a Query. The server finds the others. */
const modelReasonSchema = scopeReasonSchema.extract(["selection", "idea_request", "price", "plan", "popularity", "chat", "campaign_brief"]);

/**
 * What the model may write: any subset of the Query fields, the names it
 * could not match, the one of them the question starts from, and, with a
 * current search, whether the question refines it.
 */
const modelOutputSchema = queryInputSchema.omit({ pairHistory: true, projectFacts: true, connectionPreference: true, nonMusic: true, ideaConstraints: true }).extend({
  // The model sometimes writes this shorthand instead of a negated criterion.
  // Never let it through to the Query or infer a type exclusion from a credit.
  excludeTalentTypes: z.tuple([z.literal("producer")]).optional(),
  outOfScope: z.union([z.boolean(), modelReasonSchema]).optional(),
  unknownNames: z.array(z.string().trim().min(1)).optional(),
  unknownStart: z.string().trim().min(1).optional(),
  mode: z.enum(["new", "refine"]).optional(),
});

export type Interpreted = { refinement?: boolean; outOfScope?: boolean; reason?: ScopeReason; query: Query; unknownNames: string[]; unknownStart: string | null };

/** A request Interpret refuses before any model call: a current search that names a removed record. */
export class InterpretRefusal extends Error {
  readonly code = "invalid_request" as const;
}

/** ai.md: the Anchor is not repeated in a filter. There it would widen the filter to everything the Anchor already has. */
function withoutRepeatedAnchor(fields: QueryFields): QueryFields {
  const { anchorType, anchorId } = fields;
  const without = (ids: string[] | undefined) => ids?.filter((id) => id !== anchorId);
  if (anchorType === "genre") return { ...fields, genreIds: without(fields.genreIds) };
  if (anchorType === "segment") return { ...fields, audienceSegmentIds: without(fields.audienceSegmentIds) };
  return fields;
}

/**
 * ai.md, refining: the changes the model wrote, on top of the current
 * search. A field written replaces the current one, a list the whole list.
 * A new Anchor brings back the defaults of Result Type and goal unless the
 * model wrote them (query-spec.md rule 9).
 */
function refined(current: Query, changes: QueryFields): QueryFields {
  const base: QueryFields = { ...current };
  const anchorType = changes.anchorType === undefined ? current.anchorType : changes.anchorType;
  const anchorId = changes.anchorId === undefined ? current.anchorId : changes.anchorId;
  if (anchorType !== current.anchorType || anchorId !== current.anchorId) {
    delete base.pairHistory;
    delete base.resultType;
    delete base.simultaneous;
    delete base.goal;
    delete base.roleSlots;
    delete base.positions;
    delete base.groupConditions;
    delete base.additionalTalentIds;
  }
  if (current.resultType === "projects" && changes.resultType && changes.resultType !== "projects") delete base.simultaneous;
  if (changes.positions?.length) delete base.roleSlots;
  if (changes.roleSlots?.length) delete base.positions;
  if (changes.resultType && changes.resultType !== "projects" && changes.resultType !== "ideas") delete base.additionalTalentIds;
  if (changes.additionalTalentIds?.length) delete base.groupSize;
  delete base.nonMusic;
  delete base.ideaConstraints;
  if (changes.resultType && changes.resultType !== current.resultType &&
      (changes.resultType === "projects" || current.resultType === "projects")) delete base.goal;
  if (changes.resultType === "people" || changes.resultType === "projects") {
    delete base.roleSlots;
    delete base.positions;
    delete base.groupConditions;
    delete base.differentDivisions;
  }
  return { ...base, ...Object.fromEntries(Object.entries(changes).filter(([, v]) => v !== undefined)) };
}

/** The fields of a Query that differ from their defaults for its Anchor: the current search as the model reads it. */
export function currentSearchFields(query: Query): Partial<Query> {
  // The defaults of Result Type and goal depend on the Anchor; the Anchor itself is always written when there is one.
  const defaults = { ...fillQueryDefaults({ anchorType: query.anchorType }), anchorType: null };
  if (query.resultType === "projects") defaults.goal = "similar_audience";
  return Object.fromEntries(
    Object.entries(query).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(defaults[key as keyof Query])),
  ) as Partial<Query>;
}

/** The user message: the question alone, or after the current search it follows. */
export function interpretUserMessage(question: string, current?: Query): string {
  return current === undefined ? question : `Current search: ${JSON.stringify(currentSearchFields(current))}\nQuestion: ${question}`;
}

/**
 * The schema the model client validates with. Defaults, the rules of
 * query-spec.md, "every id exists" and "an unknown name comes from the
 * question" are part of it, so an answer that breaks one goes back to the
 * model once, with the rule that failed.
 */
export function interpretedSchema(data: ActiveData, question: string, current?: Query, missingCampaign = false, today?: string) {
  const text = plain(question);
  const partner = performancePartner(text, data);
  return modelOutputSchema.transform((output, ctx): Interpreted => {
    const { outOfScope, excludeTalentTypes, unknownNames: reported = [], unknownStart, mode, ...fields } = output;
    if (outOfScope || (mode !== "refine" && !reported.length && !unknownStart && !Object.keys(fields).length)) {
      return { outOfScope: true, ...(typeof outOfScope === "string" && { reason: outOfScope }), query: pausedQuery(question), unknownNames: [], unknownStart: null };
    }
    const problem = (message: string) => ctx.issues.push({ code: "custom", message, input: output });
    if (current !== undefined && mode === undefined) {
      problem("mode: the message gives a current search; write mode new or refine");
      return z.NEVER;
    }

    // A model guess must never introduce a personal attribute filter.
    if (queryConditions({ condition: fields.condition ?? null, positions: fields.positions ?? [], groupConditions: fields.groupConditions ?? [] })
      .some((c) => leaves(c).some((leaf) => "field" in leaf && leaf.field === "gender"))) {
      problem("gender: never infer a gender criterion");
      return z.NEVER;
    }
    const subset = current?.intent === "facts" && /^(?:doar dintre|din lista (?:asta|aceasta)|from (?:this|that) list|only among them|dintre (?:ei|ele|acestia|acestea)|din acestia|among (?:them|those)|of (?:them|those)|out of (?:them|those))\b/.test(plain(question));
    if (subset && mode !== "refine") {
      problem("mode: a subset of the current results requires refine");
      return z.NEVER;
    }
    const previous = mode === "refine" ? current : undefined;
    if ((fields.resultType === "projects" || fields.resultType === "ideas") && (fields.anchorType ?? previous?.anchorType) !== "talent") {
      return { outOfScope: true, query: pausedQuery(question), unknownNames: [], unknownStart: null };
    }
    if (excludeTalentTypes) {
      if (previous || !partner || !/\b(?:(?:exclude|excluding|without) producers|(?:fara|exclude) producatori(?:i)?)\b/.test(text)) {
        problem("excludeTalentTypes: use a negated talentTypes condition only for an explicitly excluded Talent type");
        return z.NEVER;
      }
      const excluded: Condition = { not: { field: "talentTypes", value: excludeTalentTypes[0] } };
      fields.condition = fields.condition ? { and: [excluded, fields.condition] } : excluded;
    }
    if (!previous) {
      if (individualCasting(question, fields)) fields.resultType = "people";
      if (skillQuestion(text, fields)) fields.intent = "facts";
      normalizeCasting(question, fields);
      historicalCredits(text, fields, partner);
      programmeRoster(text, fields, data);
      episodeGuestRole(text, fields);
    }
    filmCriteria(text, fields, data);
    countedStatus(question, fields);
    const required = requiredNames(question, fields.intent ?? previous?.intent, reported, unknownStart);
    const history = fields.condition && separateHistory(fields.condition, data, today);
    // A missing reference invalidates its entire rule or position. Keep
    // independent requirements when a paused search is edited.
    const unavailable: ReturnType<typeof separateHistory>[] = [];
    function available(condition: Condition) {
      const check = separateHistory(condition, data, today);
      if (!check.campaign && !check.names.length) return true;
      unavailable.push(check);
      return false;
    }
    if (fields.groupConditions) fields.groupConditions = fields.groupConditions.filter((r) => available(r.condition));
    if (fields.positions) fields.positions = fields.positions.filter(available);
    const recovered = [...(history?.names ?? []), ...unavailable.flatMap((check) => check.names)];
    for (const id of recovered) {
      // Only a literal name from this question may replace an invalid id.
      if (!hasWords(plain(question), plain(id)) || /^(brd|prj|tal)_/.test(id)) {
        problem(`rule 7: ${id} is not an id of the lists; copy ids from the lists only`);
        return z.NEVER;
      }
    }
    const unknownNames = [...new Set([...reported, ...recovered])];
    if (history) fields.condition = history.condition ?? previous?.condition ?? null;
    if (subset && previous?.condition && !history?.campaign && !recovered.length) {
      if (fields.condition === null) {
        problem("condition: keep the current search when narrowing the results");
        return z.NEVER;
      }
      if (fields.condition) fields.condition = narrowHistory(question, previous.condition, fields.condition);
    }
    // The model cannot repeat a gender filter when adding another condition.
    if (!subset && previous?.condition && fields.condition &&
        leaves(previous.condition).some((c) => "field" in c && c.field === "gender")) {
      fields.condition = { and: [previous.condition, fields.condition] };
    }
    projectParticipation(question, fields, previous);
    const asked: QueryFields = previous ? refined(previous, fields) : fields;
    if (asked.intent === "facts" && mode === "refine" && current?.intent === "rank") {
      delete asked.pairHistory;
      Object.assign(asked, { anchorId: null, anchorType: null, resultType: "people", periodStart: null, periodEnd: null,
        simultaneous: false, projectType: null, budget: null, differentDivisions: false, roleSlots: [], positions: [], groupConditions: [], additionalTalentIds: [], connectionPreference: "auto", collaboration: "any" });
    }
    for (const phrase of fields.unverified ?? []) {
      if (!question.includes(phrase) && !current?.unverified.includes(phrase)) {
        problem("unverified: copy the exact words of the question");
        return z.NEVER;
      }
    }
    const missing = [...new Set([...required, ...recovered])];
    const paused = new Set(asked.unverified);
    for (const name of missing) {
      if (![...paused].some((phrase) => hasWords(plain(phrase), plain(name)))) paused.add(name);
    }
    if (missingCampaign && ![...paused].some((phrase) => /nibiru/i.test(phrase))) paused.add(question);
    if ((history?.campaign || unavailable.some((check) => check.campaign)) && !paused.size) paused.add(question);
    if (paused.size) asked.unverified = [...paused];
    // An unresolved name occasionally becomes a bare EXISTS. Do not retain
    // this placeholder or erase an earlier search on a paused refinement.
    if (missing.length && fields.condition && "history" in fields.condition) {
      const { min = 1, ...criteria } = fields.condition.history;
      if (min === 1 && !Object.keys(criteria).length) asked.condition = previous?.condition ?? null;
    }
    if (paused.size && fields.condition === null && previous) asked.condition = previous.condition;
    applyIdeaBrief(question, asked, fields, previous);
    const complete = querySchema.safeParse(fillQueryDefaults(withoutRepeatedAnchor(asked)));
    if (!complete.success) {
      for (const issue of complete.error.issues) problem(`${issue.path.join(".")}: ${issue.message}`);
      return z.NEVER;
    }
    if (subset && previous && widensSubset(previous, complete.data)) {
      problem("mode: a subset must preserve all existing filters and exclusions. Write only fields that narrow the results.");
      return z.NEVER;
    }
    const problems = [
      ...findUnknownQueryIds(complete.data, data).map((id) => `rule 7: ${id} is not an id of the lists; copy ids from the lists only`),
      ...constraintProblems(question, complete.data, data, previous),
      ...(!previous && !complete.data.unverified.length ? historyProblems(text, complete.data, partner) : []),
      ...historyIdentityProblems(question, complete.data, data, previous),
      ...unknownNameProblems(unknownNames, question, complete.data, data),
      ...unknownStartProblems(unknownStart, unknownNames, complete.data),
    ];
    if (problems.length > 0) {
      problems.forEach(problem);
      return z.NEVER;
    }
    // A stand-in for an unknown historical subject must not survive when
    // the user removes that requirement from a paused ranking.
    if (unknownStart && missing.some((name) => plain(name) === plain(unknownStart))) {
      const query = { ...complete.data, anchorType: null, anchorId: null, goal: asked.goal ?? "balanced" as const };
      return { query, unknownNames, unknownStart: null };
    }
    return { query: complete.data, unknownNames, unknownStart: unknownStart ?? null, ...(previous && { refinement: true }) };
  });
}

/**
 * @param call The model client; a test passes its own.
 * @param today `YYYY-MM-DD`, read once by the endpoint.
 */
export async function interpret(
  question: string,
  data: ActiveData,
  today: string,
  call: typeof callModel,
  system = interpretSystemMessage(data, today),
  current?: Query,
): Promise<InterpretResult> {
  const split = splitPreference(question);
  if (!split.question && split.preference) {
    if (current?.intent !== "rank") return refusal(question);
    return { query: { ...current, connectionPreference: split.preference }, warnings: [] };
  }
  const answer = await interpretCasting(split.question, data, today, call, system, current);
  if (split.preference && answer.query.intent === "rank" && !answer.warnings.some((w) => w.code === "out_of_scope")) {
    return { ...answer, query: { ...answer.query, connectionPreference: split.preference } };
  }
  return answer;
}

async function interpretCasting(
  question: string, data: ActiveData, today: string, call: typeof callModel, system: string, current?: Query,
): Promise<InterpretResult> {
  if (talentMentions(question, data).ambiguous) return refusal(question, "clarify");
  if (current && newExperienceQuestion(question, current)) current = undefined;
  const exclusion = current && excludeFromSearch(question, data, current);
  if (exclusion) return exclusion;
  const pair = pairQuestion(question, data, current);
  if (pair) return pair;
  const history = projectFactQuestion(question, data, current?.projectFacts);
  if (history) return history;
  if (current?.projectFacts) {
    if (/^(?:doar|numai|fara|dintre|only|just|without|among)\b/.test(plain(question))) return refusal(question, "clarify");
    current = undefined;
  }
  const direct = outsideScope(question) ?? namedPlacement(question, data) ??
    episodeQuestion(question, data, !!current) ?? unsupportedRequest(question, data);
  if (direct) return direct;
  const missingCampaign = missingNibiruCampaign(question, data, today);
  if (!current && missingCampaign && standaloneCampaign(question)) {
    return { query: fillQueryDefaults({ intent: "facts", unverified: [question] }), warnings: [] };
  }
  const { outOfScope, reason, refinement, query, unknownNames, unknownStart } = await call({
    job: "interpret",
    system,
    // Keep the preference in the cache key and in refinements. The model
    // sees only the fields it can write.
    user: interpretUserMessage(question, current && { ...current, pairHistory: undefined, connectionPreference: "auto" }),
    schema: interpretedSchema(data, question, current, missingCampaign, today),
  });
  if (outOfScope) return refusal(question, reason);
  if (query.resultType === "ideas" && (unknownNames.length || unknownStart)) return refusal(question, "one_talent");
  const unsupportedAnswer = sameEpisodeLimit(question, query, data) ?? checkScope(question, query, data, refinement ? current : undefined);
  if (unsupportedAnswer) return unsupportedAnswer;
  const others = unknownNames.filter((name) => unknownStart === null || plain(name) !== plain(unknownStart));
  const warnings: InterpretResult["warnings"] = others.map((name) => ({ code: "unknown_name", params: { name } }));
  if (unknownStart !== null) warnings.unshift({ code: query.anchorType === null ? "unknown_start" : "stand_in", params: { name: unknownStart } });
  return { query, warnings };
}

type Lists = { data: ActiveData; dataVersion: number };

/** More approvals than this while one question is read is not a demo, and not worth a fourth model call. */
const MAX_ASKS = 3;

/**
 * Interpret on the Store as it is when the answer leaves. The model takes
 * seconds; an approval in that time may remove a record the Query names, and
 * the Interface would then run a Query that is refused. When that happened,
 * the question is asked again, with the lists as they are now.
 */
export async function interpretFromStore(
  question: string,
  read: () => Promise<Lists>,
  today: string,
  call: typeof callModel,
  cache: InterpretCache,
  current?: Query,
): Promise<InterpretResult> {
  let lists = await read();
  for (let asks = 1; asks <= MAX_ASKS; asks++) {
    const { data, dataVersion } = lists;
    const removed = current === undefined ? [] : findUnknownQueryIds(current, data);
    if (removed.length > 0) throw new InterpretRefusal(`current: rule 7: not in Active Data: ${removed.join(", ")}`);
    const system = interpretSystemMessage(data, today);
    const user = interpretUserMessage(question, current);
    const answer = await cache.get({ question: user, today, dataVersion, system }, () =>
      interpret(question, data, today, call, system, current),
    );
    const now = await read();
    if (now.dataVersion === lists.dataVersion) return answer;
    lists = now;
  }
  throw new Error(`Active Data changed under the question ${MAX_ASKS} times in a row`);
}
