import { asksForFit, collaborationCount, unsupportedClaim } from "./interpretClaims";
import { addsExclusions, exclusionEdit, fixedParticipant } from "./interpretExclusions";
import { experienceEdit, experienceProblem } from "./interpretExperience";
import { audioCredits, recordingQuery } from "./interpretRecording";
import { asksForWritingCredits } from "../../shared/songwriting";
import { projectParticipation } from "./interpretCapacity";
import { datedPerformance, performanceCriteria } from "./interpretMusic";
import { featuredCredit } from "./interpretFeatured";
import { exactCount, simpleParticipation } from "./interpretCounts";
import { projectAbsence } from "./interpretAbsence";
import { isDeepStrictEqual } from "node:util";
import { gendered, genderSupported } from "./interpretGender";
import { filmCastLookup, filmCriteria, filmFactScope } from "./interpretFilm";
import { misspells, talentMentions, talentReferences } from "./interpretNames";
import { pairQuestion } from "./interpretPairs";
import { previousOnly, splitPreference } from "./interpretPreference";
import { podcastGuests } from "./interpretPodcastGuests";
import { episodeAnswer, episodeCreditRoles, episodeGuestRole } from "./interpretEpisodes";
import { applyIdeaBrief, ideaFormatEdit } from "./interpretIdeas";
import { z } from "zod";
import { leaves, type Condition } from "../../shared/condition";
import type { ActiveData } from "../../shared/activeData";
import { mergeConstraints } from "../../shared/pitchConstraints";
import { NOT_APPLIED_MAX, scopeReasonSchema, type InterpretResult, type ScopeReason } from "../../shared/api";
import { idSchema } from "../../shared/enums";
import {
  type ProjectFactRequest, type QueryInput as QueryFields, fillQueryDefaults, findUnknownQueryIds, fixedIdea, projectFactFields, recordingRequest,
  queryInputSchema, querySchema, type Query,
} from "../../shared/query";
import { campaignCreditsMissing, individualCasting, podcastHistory, programmeRoster, realityExperience, separateHistory, skillQuestion } from "./interpretConditions";
import type { InterpretCache } from "./interpretCache";
import {
  hasWords, plain, requiredNames, unknownNameProblems, unknownStartProblems,
} from "./interpretEvidence";
import { amongThem, bareCampaignBrief, broadensFacts, checkScope, followUpScope, historyIdentityProblems, nearestQueries, normalizeCasting, pausedQuery, podcastTopic, refusal, unknownCampaign } from "./interpretScope";
import { countedStatus, guestCredits, memberScope, simpleGroup } from "./interpretGroups";
import { constraintProblems, sameEpisodeLimit, titles } from "./interpretSafeguards";
import { interpretSystemMessage } from "./interpretPrompt";
import { AiError, type callModel } from "./modelClient";
import { jsonTextOf } from "./modelOutput";

// Job 1, Interpret (docs/01-architecture/ai.md): a question in, one Query
// out. The model only fills in fields; whether they make a Query is decided
// here, and the Engine alone chooses Talents.

/** The reasons the model may give for a question it cannot turn into a Query. The server finds the others. */
const modelReasonSchema = scopeReasonSchema.extract(["selection", "idea_request", "price", "plan", "popularity", "chat", "campaign_brief",
  "missing_credits", "pair_history", "feasibility"]);

/** A fact request as the model writes it. `factRequest` settles the combinations its kind does not take. */
const modelFactsSchema = projectFactFields.extend({
  kind: projectFactFields.shape.kind.optional(),
  guestOnly: z.boolean().optional(),
  castOnly: z.boolean().optional(),
});

/**
 * What the model may write: any subset of the Query fields, the Genres to
 * exclude, the words no field can express, the names it could not match,
 * the one of them the question starts from, and, with a current search,
 * whether the question refines it.
 */
const modelOutputSchema = queryInputSchema.omit({ pairHistory: true, connectionPreference: true, nonMusic: true, ideaConstraints: true }).extend({
  projectFacts: modelFactsSchema.or(recordingRequest).optional(),
  excludeGenreIds: z.array(idSchema).optional(),
  notApplied: z.array(z.string().trim().min(1)).optional(),
  outOfScope: z.union([z.boolean(), modelReasonSchema]).optional(),
  genderWord: z.string().trim().min(1).optional(),
  unknownNames: z.array(z.string().trim().min(1)).optional(),
  unknownStart: z.string().trim().min(1).optional(),
  mode: z.enum(["new", "refine"]).optional(),
});

export type Interpreted = {
  refinement?: boolean; outOfScope?: boolean; reason?: ScopeReason; query: Query; unknownNames: string[]; unknownStart: string | null;
  /** The Anchor that stood in for `unknownStart` became a filter. */
  standIn?: boolean;
  notApplied?: string[];
};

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

/** query-spec.md rule 3: groups cannot start from a Genre or a Segment, so that Anchor becomes the matching filter. */
function groupsWithoutAnchor(asked: QueryFields, goal: QueryFields["goal"]): boolean {
  const { anchorType, anchorId } = asked;
  if (asked.resultType !== "groups" || !anchorId || (anchorType !== "genre" && anchorType !== "segment")) return false;
  const key = anchorType === "genre" ? "genreIds" : "audienceSegmentIds";
  Object.assign(asked, { [key]: [...new Set([...(asked[key] ?? []), anchorId])], anchorType: null, anchorId: null, goal });
  return true;
}

/** Excluded Genres join the conditions already there, each as its own negated test. */
function withoutGenres(condition: Condition | null, genreIds: string[]): Condition {
  const excluded = [...new Set(genreIds)].map((value): Condition => ({ not: { field: "genreIds", value } }));
  const kept = condition === null ? [] : "and" in condition ? condition.and : [condition];
  const all = [...kept, ...excluded.filter((c) => !kept.some((k) => isDeepStrictEqual(k, c)))];
  return all.length === 1 ? all[0] : { ...(condition && "and" in condition && condition), and: all };
}

/** `relationship` takes two Talents and no date or Project; with one of those the question is about their Projects. */
function factRequest(written: z.infer<typeof modelFactsSchema>, data: ActiveData): ProjectFactRequest {
  const { guestOnly, castOnly, ...rest } = written;
  let kind = written.kind ?? (written.withTalentId ? "relationship" : "projects");
  if (kind === "relationship" && (!rest.withTalentId || rest.projectId || rest.from || rest.to)) kind = "projects";
  const series = data.projects.some((p) => p.id === rest.projectId && p.type === "video_series");
  if (kind === "projects" && (guestOnly || series)) kind = "episodes";
  return { ...rest, kind, ...(guestOnly && kind === "episodes" && { guestOnly: true as const }),
    ...(castOnly && kind === "films" && { castOnly: true as const }) };
}

/** Both Talents of a fact request come from the question, and no Talent named there is left out. */
function factProblems(question: string, facts: ProjectFactRequest, data: ActiveData, current?: Query): string[] {
  if (facts.kind === "recording") return [];
  const asked = [facts.talentId, ...(facts.withTalentId ? [facts.withTalentId] : [])];
  const known = talentReferences(question, data);
  const before = current?.projectFacts;
  const prior = before?.talentId ? [before.talentId, ...(before.withTalentId ? [before.withTalentId] : [])] : [];
  // A refinement without a named recast must retain every original subject.
  const recast = asked.every((id) => known.has(id)) && talentMentions(question, data).ids.size > 0;
  if (!recast && prior.some((id) => !asked.includes(id))) {
    return ["projectFacts: keep both participants when changing the kind or date of their shared work"];
  }
  for (const id of [before?.talentId, before?.withTalentId, current?.anchorType === "talent" ? current.anchorId : null]) {
    if (id) known.add(id);
  }
  return [
    ...asked.filter((id) => !known.has(id)).map((id) => `projectFacts: ${id} is not named in the question. Use the exact ids from the lists, or write the name in unknownNames.`),
    ...[...talentMentions(question, data).ids].filter((id) => !asked.includes(id)).map((id) => `projectFacts: ${id} is named in the question and missing here`),
  ];
}

/** What a fact request already says. Any other filter next to it fails the rules of the Query. */
function factFields(fields: QueryFields, facts: z.infer<typeof modelFactsSchema>, data: ActiveData): QueryFields {
  const { condition, ...others } = fields;
  const rest = { ...others };
  for (const key of ["anchorType", "anchorId", "additionalTalentIds", "resultType", "goal", "projectType", "limit", "groupSize"] as const) delete rest[key];
  // Some answers put the date window beside projectFacts. Only fold a
  // positive, compatible window into the request. Leave every other
  // condition for Query validation to reject rather than lose a filter.
  if (condition && "history" in condition) {
    const { from, to, ...other } = condition.history;
    if (!Object.keys(other).length && (from || to) &&
        (!from || !facts.from || facts.from === from) && (!to || !facts.to || facts.to === to)) {
      // Normalize the kind after merging. Dated work between two Talents
      // is a Project list, even if the model started with a relationship.
      const dated = { ...facts, ...(from && { from }), ...(to && { to }) };
      return { ...rest, intent: "facts", projectFacts: factRequest(dated, data) };
    }
  }
  return { ...rest, condition, intent: "facts", projectFacts: factRequest(facts, data) };
}

/**
 * A correction may not become another request (ai.md, client step 5): it
 * keeps the Talents and Projects the question names, and the mode.
 */
export function sameRequest(question: string, data: ActiveData) {
  const text = plain(question);
  const talents = talentReferences(question, data);
  const read = (answer: string) => {
    const json = jsonTextOf(answer) ?? "";
    return { ids: new Set(json.match(/\b(?:tal|prj)_[a-z0-9_]+/g)), mode: /"mode"\s*:\s*"(new|refine)"/.exec(json)?.[1] };
  };
  const named = (id: string) => talents.has(id) ||
    data.projects.some((p) => p.id === id && titles(p.title, p.type).some((title) => title.length >= 4 && hasWords(text, title)));
  // "Episode 292 of X" may name the series first and its episode after the correction.
  const parent = new Map(data.projects.map((p) => [p.id, p.parentId]));
  return (rejected: string, corrected: string) => {
    const [before, after] = [read(rejected), read(corrected)];
    return [...before.ids].every((id) => after.ids.has(id) || !named(id) || [...after.ids].some((other) => parent.get(other) === id)) && (!before.mode || before.mode === after.mode);
  };
}

/** The words of the question no field expresses, as the question has them. What pauses the search is in `unverified`. */
function saidAndNotApplied(question: string, phrases: string[], unverified: string[]) {
  const text = plain(question);
  const kept = phrases.map((p) => p.replace(/[.?!,;]+$/, "")).filter((p) => p && hasWords(text, plain(p)) &&
    !unverified.some((u) => hasWords(plain(u), plain(p))));
  return [...new Set(kept)].slice(0, NOT_APPLIED_MAX);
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
    // Additional Talents with the new Anchor are another cast for the same idea or placement.
    if (!changes.additionalTalentIds?.length || current.resultType === "people" || current.resultType === "groups") delete base.resultType;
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
  if (!current) return question;
  const fields = currentSearchFields(current);
  delete fields.connectionPreference;
  if (fields.pairHistory) {
    // Removing server-only filters can otherwise leave an empty search.
    delete fields.pairHistory;
    fields.intent = current.intent;
    fields.resultType = current.resultType;
    fields.groupSize = current.groupSize;
  }
  return `Current search: ${JSON.stringify(fields)}\nQuestion: ${question}`;
}

/**
 * The schema the model client validates with. Defaults, the rules of
 * query-spec.md, "every id exists" and "an unknown name comes from the
 * question" are part of it, so an answer that breaks one goes back to the
 * model once, with the rule that failed.
 */
export function interpretedSchema(data: ActiveData, question: string, current?: Query, today?: string) {
  const text = plain(question);
  const exclusions = exclusionEdit(question, current, data);
  const prepare = (answer: unknown) => {
    const normalized = realityExperience(podcastHistory(answer, data), text);
    return episodeAnswer(normalized, question, data);
  };
  return z.preprocess(prepare, modelOutputSchema).transform((output, ctx): Interpreted => {
    const group = !current || output.mode === "new" ? simpleGroup(question, data) : undefined;
    if (group) output = { ...group, mode: output.mode };
    const dated = datedPerformance(question, current);
    if (dated) output = { mode: "refine", condition: dated };
    if (output.outOfScope === "campaign_brief" && !current) {
      const history = simpleParticipation(text, data);
      if (history) output = { intent: "facts", condition: { history } };
    }
    if (output.outOfScope === "idea_request" && current?.resultType === "ideas") {
      const projectType = ideaFormatEdit(text);
      if (projectType && projectType !== current.projectType) output = { mode: "refine", projectType };
    }
    if (exclusions && current) {
      if (exclusions.fixed || output.mode === "new") {
        return { query: pausedQuery(question), outOfScope: true, reason: "clarify", unknownNames: [], unknownStart: null };
      }
      const ids = new Set([...current.excludeTalentIds, ...(output.excludeTalentIds ?? [])]);
      if ([...exclusions.ids].some(id => !ids.has(id)) ||
          [...ids].some(id => !exclusions.ids.has(id) && !current.excludeTalentIds.includes(id))) {
        ctx.issues.push({ code: "custom", input: output,
          message: `excludeTalentIds: preserve prior exclusions and add ${[...exclusions.ids].join(", ")}` });
        return z.NEVER;
      }
      // A list edit cannot reset a group, replace a position or recast the Anchor.
      output = { mode: output.mode, excludeTalentIds: [...ids], ...(exclusions.internal && { includeExternal: false }) };
    }
    const {
      outOfScope, excludeGenreIds = [], notApplied = [], projectFacts, genderWord, unknownNames: written = [], unknownStart, mode, ...rest
    } = output;
    // A name with a typing slip is not unknown when the answer already uses its Talent.
    const used = [rest.anchorId, ...(rest.additionalTalentIds ?? []), ...(rest.excludeTalentIds ?? []), projectFacts?.talentId, projectFacts?.withTalentId,
      ...(rest.condition ? leaves(rest.condition).map((leaf) => "history" in leaf ? leaf.history.withTalentId : leaf.value) : [])];
    const reported = written.filter((name) => !used.some((id) => id && misspells(name, id, data)));
    // A duplicated unknownNames key can leave the final list empty.
    // The usual name, Anchor and history checks still apply below.
    if (!written.length && unknownStart && rest.budget != null && /\b(?:campaign|campanie)\b/.test(text) &&
        (rest.platforms?.length || rest.audienceSegmentIds?.length || rest.anchorType === "segment")) {
      reported.push(unknownStart);
    }
    let fields: QueryFields = rest;
    const refused = (reason?: ScopeReason): Interpreted => (
      { outOfScope: true, ...(reason && { reason }), query: pausedQuery(question), unknownNames: [], unknownStart: null });
    const audio = audioCredits(question, data);
    if (audio) return { query: audio, unknownNames: [], unknownStart: null };
    // A valid performance lookup can still omit a required writing credit.
    if (asksForWritingCredits(question) || projectFacts?.kind === "recording") {
      const query = recordingQuery(question, data, current);
      if (!query || reported.length || unknownStart) return refused("missing_credits");
      return { query, unknownNames: [], unknownStart: null };
    }
    const empty = !reported.length && !unknownStart && !Object.keys(fields).length && !excludeGenreIds.length && !projectFacts;
    if (outOfScope === "popularity" && /\b(?:most experience|most experienced|cea mai multa experienta)\b/.test(text)) {
      return refused("experience_measure");
    }
    if (outOfScope || (mode !== "refine" && empty)) {
      // Only an idea on screen has a box for its style.
      if (outOfScope === "idea_request" && current?.resultType !== "ideas") return refused("clarify");
      return refused(typeof outOfScope === "string" ? outOfScope : undefined);
    }
    const problem = (message: string) => ctx.issues.push({ code: "custom", message, input: output });
    // A retry cannot change an explicit mode (sameRequest).
    if (current && !current.projectFacts && amongThem(text) && (mode === "new" || projectFacts)) return refused("clarify");
    if (current !== undefined && !current.projectFacts && mode === undefined) {
      problem("mode: the message gives a current search; write mode new or refine");
      return z.NEVER;
    }
    // A list of Projects has no people to filter: a change to it is another fact request.
    if (current?.projectFacts && mode === "refine" && !projectFacts) return refused("clarify");
    // An idea on screen takes its style in its own box. The cast and the kind of project stay searches.
    const styles = ["platforms", "energyLevels", "communicationStyles"];
    if (current && fixedIdea(current) && mode === "refine" && !projectFacts && !excludeGenreIds.length && !reported.length &&
        Object.keys(fields).every((key) => styles.includes(key))) return refused("idea_request");
    if (projectFacts) {
      fields = factFields(fields, projectFacts, data);
      filmFactScope(text, fields, mode === "refine" ? current : undefined);
    }
    const previous = mode === "refine" && !projectFacts ? current : undefined;

    if (previous && fields.excludeTalentIds?.length && addsExclusions(question)) {
      if (fields.excludeTalentIds.some(id => fixedParticipant(previous, id))) return refused("clarify");
      fields.excludeTalentIds = [...new Set([...previous.excludeTalentIds, ...fields.excludeTalentIds])];
    }

    // A model guess must never introduce a personal attribute filter. The model
    // shows the word of the question that asks for it, outside any name, or the
    // current search already has it.
    if (!genderSupported(question, genderWord, fields, data, previous)) {
      problem("gender: never infer a gender criterion. Write it only with genderWord, the exact word of the question that asks for it");
      return z.NEVER;
    }
    if ((fields.resultType === "projects" || fields.resultType === "ideas") && (fields.anchorType ?? previous?.anchorType) !== "talent") return refused();
    // One described person is a filter, not a position of a group.
    if (fields.resultType === "people" && fields.positions?.length === 1) {
      fields.condition = fields.condition ? { and: [fields.condition, fields.positions[0]] } : fields.positions[0];
      delete fields.positions;
    }
    if (excludeGenreIds.length) {
      fields.condition = withoutGenres(fields.condition === undefined ? previous?.condition ?? null : fields.condition, excludeGenreIds);
    }
    let appliedTopic: string | undefined;
    if (!previous) {
      if (individualCasting(question, fields)) fields.resultType = "people";
      if (skillQuestion(text, fields)) fields.intent = "facts";
      normalizeCasting(question, fields);
      appliedTopic = podcastTopic(question, fields, data);
      performanceCriteria(question, fields, data);
      programmeRoster(text, fields, data);
      if (!reported.length && !unknownStart && podcastGuests(text, fields, data) === "clarify") return refused("clarify");
      episodeGuestRole(text, fields);
      episodeCreditRoles(question, fields, data);
    }
    projectAbsence(text, fields, data, !!previous);
    featuredCredit(text, fields, previous);
    filmCriteria(text, fields, data);
    exactCount(text, fields, data);
    memberScope(question, fields);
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
    // The model cannot repeat a gender filter when adding another condition.
    if (previous?.condition && fields.condition && gendered(previous.condition) && !gendered(fields.condition)) {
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
    if (!paused.size && (history?.campaign || unavailable.some((check) => check.campaign) || campaignCreditsMissing(text, data, today))) paused.add(question);
    if (paused.size) asked.unverified = [...paused];
    // An unresolved name occasionally becomes a bare EXISTS. Do not retain
    // this placeholder or erase an earlier search on a paused refinement.
    if (missing.length && fields.condition && "history" in fields.condition) {
      const { min = 1, ...criteria } = fields.condition.history;
      if (min === 1 && !Object.keys(criteria).length) asked.condition = previous?.condition ?? null;
    }
    if (paused.size && fields.condition === null && previous) asked.condition = previous.condition;
    applyIdeaBrief(question, asked, fields, previous);
    if (asked.anchorType === "talent" && asked.intent !== "facts" && (asked.resultType ?? "people") === "people" && previousOnly(question)) {
      asked.collaboration = "worked_before";
    }
    const standIn = groupsWithoutAnchor(asked, fields.goal);
    const experienceError = experienceProblem(text, asked, previous);
    if (experienceError) {
      problem(experienceError);
      return z.NEVER;
    }
    const complete = querySchema.safeParse(fillQueryDefaults(withoutRepeatedAnchor(asked)));
    if (!complete.success) {
      for (const issue of complete.error.issues) problem(`${issue.path.join(".")}: ${issue.message}`);
      return z.NEVER;
    }
    const problems = [
      ...findUnknownQueryIds(complete.data, data).map((id) => `rule 7: ${id} is not an id of the lists; copy ids from the lists only`),
      ...(complete.data.projectFacts ? factProblems(question, complete.data.projectFacts, data, mode === "refine" ? current : undefined) : []),
      ...constraintProblems(question, complete.data, data, previous),
      ...historyIdentityProblems(question, complete.data, data, previous),
      ...unknownNameProblems(unknownNames, question, complete.data, data),
      ...unknownStartProblems(unknownStart, unknownNames, complete.data),
    ];
    if (problems.length > 0) {
      problems.forEach(problem);
      return z.NEVER;
    }
    if (previous && today && amongThem(text) && broadensFacts(previous, complete.data, data, today)) {
      problem("condition: keep all previous requirements. This answer adds people outside the previous list.");
      return z.NEVER;
    }
    // What became a direction for the Pitch of an idea is applied.
    const lost = saidAndNotApplied(question, notApplied, complete.data.unverified)
      .filter(phrase => !appliedTopic || plain(phrase).replace(/^(?:despre|about|on) /, "") !== appliedTopic)
      .filter((phrase) => !complete.data.ideaConstraints || !mergeConstraints([], phrase)?.length);
    // The same search again is no answer to a question that asked for a change.
    if (empty && !lost.length && previous && isDeepStrictEqual(complete.data, previous)) return refused("clarify");
    // A stand-in for an unknown historical subject must not survive when
    // the user removes that requirement from a paused ranking.
    if (unknownStart && missing.some((name) => plain(name) === plain(unknownStart))) {
      const query = { ...complete.data, anchorType: null, anchorId: null, goal: asked.goal ?? "balanced" as const };
      return { query, unknownNames, unknownStart: null, notApplied: lost };
    }
    return { query: complete.data, unknownNames, unknownStart: unknownStart ?? null, notApplied: lost,
      ...(standIn && { standIn }), ...(previous && { refinement: true }) };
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
  if (current?.anchorType === "talent" && current.intent === "rank" && current.resultType === "people" &&
      previousOnly(question) === "standalone") {
    return { query: { ...current, collaboration: "worked_before" }, warnings: [] };
  }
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
  const mentions = talentMentions(question, data);
  if (mentions.ambiguous) return refusal(question, "clarify");
  const campaignBrief = unknownCampaign(question, data);
  if (campaignBrief) return campaignBrief;
  const credits = guestCredits(question);
  if (credits) return credits.query ? { query: credits.query, warnings: [] } : refusal(question, "guest_credits", credits.choices);
  const edit = experienceEdit(question, current);
  if (edit) return { query: edit, warnings: [] };
  const pair = pairQuestion(question, data, today, current);
  if (pair) return pair;
  const read = await call({
    job: "interpret",
    system,
    sameRequest: sameRequest(question, data),
    // Keep the preference in the cache key and in refinements. The model
    // sees only the fields it can write.
    user: interpretUserMessage(question, current),
    schema: interpretedSchema(data, question, current, today),
  }).catch((error: unknown) => {
    // Two answers that cannot be used mean the question was not understood.
    if (error instanceof AiError && error.code === "ai_invalid_output") return null;
    throw error;
  });
  const missing = followUpScope(question, current);
  if (missing) return refusal(question, missing);
  const count = collaborationCount(question, data);
  if (count) return count;
  const claim = mentions.ids.size === 2 && asksForFit(mentions.rest) ? "pair_fit" : unsupportedClaim(question, current);
  if (claim) return refusal(question, claim, nearestQueries(question, claim, data, today));
  const film = !current && filmCastLookup(question);
  if (film) return { query: fillQueryDefaults({ intent: "facts", condition: film }), warnings: [] };
  if (!read) {
    const writing = asksForWritingCredits(question);
    const query = audioCredits(question, data) ?? (writing ? recordingQuery(question, data, current) : undefined);
    return query ? { query, warnings: [] } : refusal(question, writing ? "missing_credits" : "clarify");
  }
  const { outOfScope, reason, refinement, query, unknownNames, unknownStart, standIn, notApplied } = read;
  if (outOfScope) {
    // Two Talents named in the question are the subject, not a result on screen.
    const [talentId, withTalentId, ...others] = reason === "selection" ? talentMentions(question, data).ids : [];
    if (withTalentId && !others.length) {
      return { query: fillQueryDefaults({ intent: "facts", resultType: "projects", projectFacts: { talentId, withTalentId, kind: "relationship" } }), warnings: [] };
    }
    return refusal(question, reason, nearestQueries(question, reason, data, today));
  }
  if (!refinement && bareCampaignBrief(query, unknownNames, unknownStart)) return refusal(question, "campaign_brief");
  if (query.resultType === "ideas" && (unknownNames.length || unknownStart)) return refusal(question, "one_talent");
  const unsupportedAnswer = sameEpisodeLimit(question, query, data) ?? checkScope(question, query, data, refinement ? current : undefined);
  if (unsupportedAnswer) return unsupportedAnswer;
  const campaign = !refinement && !standIn && query.resultType === "people" && query.intent === "rank" &&
    query.budget !== null && unknownStart !== null &&
    (query.projectType === "brand_campaign" || (!query.projectType && /\b(?:campaign|campanie)\b/i.test(question)));
  if (campaign && !query.projectType) query.projectType = "brand_campaign";
  if (campaign && bareCampaignBrief({ ...query, projectType: "brand_campaign", budget: null }, [], null)) {
    const pause = refusal(question, "campaign_target");
    pause.query.budget = query.budget;
    pause.query.projectType = "brand_campaign";
    pause.warnings.push({ code: "unknown_name", params: { name: unknownStart } });
    return pause;
  }
  const others = unknownNames.filter((name) => unknownStart === null || plain(name) !== plain(unknownStart));
  const warnings: InterpretResult["warnings"] = others.map((name) => ({ code: "unknown_name", params: { name } }));
  if (unknownStart !== null) {
    const code = campaign ? "unknown_name" : query.anchorType === null && !standIn ? "unknown_start" : "stand_in";
    warnings.unshift({ code, params: { name: unknownStart } });
  }
  return { query, warnings, ...(notApplied?.length && { notApplied }) };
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
    // A literal question can contain the same text as a rendered follow-up.
    const answer = await cache.get({ question, current, today, dataVersion, system }, () =>
      interpret(question, data, today, call, system, current),
    );
    const now = await read();
    if (now.dataVersion === lists.dataVersion) return answer;
    lists = now;
  }
  throw new Error(`Active Data changed under the question ${MAX_ASKS} times in a row`);
}
