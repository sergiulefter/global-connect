import { conditionSchema, groupConditionSchema, leaves, maxGroupConditions, profileSchema, queryConditions } from "./condition";
import { pitchConstraintsSchema } from "./pitchConstraints";
import { z } from "zod";
import {
  communicationStyleSchema,
  dateSchema,
  energyLevelSchema,
  idSchema,
  platformSchema,
  projectTypeSchema,
  roleSchema,
  talentTypeSchema,
} from "./enums";

// The Query of docs/01-architecture/query-spec.md: the only definition used
// by the Interface, the API and the Engine.

export const anchorTypeSchema = z.enum(["talent", "project", "brand", "genre", "segment"]);
export type AnchorType = z.infer<typeof anchorTypeSchema>;

export const resultTypeSchema = z.enum(["people", "groups", "projects", "ideas"]);
export type ResultType = z.infer<typeof resultTypeSchema>;

export const goalSchema = z.enum(["new_audience", "similar_audience", "balanced"]);
export type Goal = z.infer<typeof goalSchema>;

export const connectionPreferenceSchema = z.enum(["auto", "discovery", "balanced", "proven"]);
export type ConnectionPreference = z.infer<typeof connectionPreferenceSchema>;

export const collaborationSchema = z.enum(["never_worked", "worked_before", "any"]);
export type Collaboration = z.infer<typeof collaborationSchema>;

export const pairKindSchema = z.enum(["performance", "production", "direction", "podcast", "entertainment"]);
export type PairKind = z.infer<typeof pairKindSchema>;
export const pairPeriodSchema = z.strictObject({
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  only: z.literal(true).optional(),
}).refine(({ from, to }) => !!(from || to) && (!from || !to || from <= to), "choose a valid collaboration period");
export type PairPeriod = z.infer<typeof pairPeriodSchema>;

const pairHistorySchema = z.array(z.strictObject({
  kind: pairKindSchema,
  mode: collaborationSchema.exclude(["any"]),
  period: pairPeriodSchema.optional(),
}).refine((rule) => !rule.period?.only || rule.mode === "worked_before",
  "only applies to required credits")).min(1).max(pairKindSchema.options.length).refine(
  (rules) => new Set(rules.map((rule) => rule.kind)).size === rules.length,
  "select one mode per collaboration kind",
);
export type PairHistory = z.infer<typeof pairHistorySchema>;

export const projectFactKind = z.enum(["projects", "songs", "videos", "episodes", "films", "festivals", "relationship"]);
export const projectFactFields = z.strictObject({
  talentId: idSchema,
  withTalentId: idSchema.optional(),
  kind: projectFactKind,
  projectId: idSchema.optional(),
  guestOnly: z.literal(true).optional(),
  castOnly: z.literal(true).optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
});
export const recordingRequest = z.strictObject({
  kind: z.literal("recording"), projectId: idSchema, talentId: idSchema.optional(),
  withTalentId: z.never().optional(), guestOnly: z.never().optional(), castOnly: z.never().optional(),
  from: z.never().optional(), to: z.never().optional(),
});
const projectFactRequest = projectFactFields.refine((r) => r.talentId !== r.withTalentId && (!r.from || !r.to || r.from <= r.to) &&
  (!r.guestOnly || r.kind === "episodes") &&
  (!r.castOnly || r.kind === "films") &&
  (r.kind !== "relationship" || (r.withTalentId && !r.projectId && !r.from && !r.to)),
  "choose distinct Talents and a valid Project scope").or(recordingRequest);
export type TalentProjectRequest = z.infer<typeof projectFactFields>;
export type ProjectFactRequest = z.infer<typeof projectFactRequest>;

const queryFields = z.strictObject({
  projectFacts: projectFactRequest.optional(),
  intent: z.enum(["rank", "facts"]).default("rank"),
  connectionPreference: connectionPreferenceSchema.default("auto"),
  profile: profileSchema.default("auto"),
  condition: conditionSchema.nullable().default(null),
  positions: z.array(conditionSchema).max(3).default([]),
  groupConditions: z.array(groupConditionSchema).max(maxGroupConditions).default([]),
  simultaneous: z.boolean().default(false),
  roleSlots: z.array(roleSchema).max(3).default([]),
  unverified: z.array(z.string().trim().min(1).max(500)).max(32).default([]),
  anchorType: anchorTypeSchema.nullable(),
  anchorId: idSchema.nullable(),
  ideaConstraints: pitchConstraintsSchema.optional(),
  nonMusic: z.literal(true).optional(),
  additionalTalentIds: z.array(idSchema).max(2).default([]),
  resultType: resultTypeSchema,
  groupSize: z.union([z.literal(2), z.literal(3)]),
  periodStart: dateSchema.nullable(),
  periodEnd: dateSchema.nullable(),
  goal: goalSchema,
  collaboration: collaborationSchema,
  pairHistory: pairHistorySchema.optional(),
  differentDivisions: z.boolean(),
  includeExternal: z.boolean(),
  talentTypes: z.array(talentTypeSchema),
  divisionIds: z.array(idSchema),
  genreIds: z.array(idSchema),
  audienceSegmentIds: z.array(idSchema),
  skillIds: z.array(idSchema),
  roles: z.array(roleSchema),
  platforms: z.array(platformSchema),
  energyLevels: z.array(energyLevelSchema),
  communicationStyles: z.array(communicationStyleSchema),
  projectType: projectTypeSchema.nullable(),
  budget: z.number().int().nonnegative().nullable(),
  excludeTalentIds: z.array(idSchema),
  limit: z.number().int().min(1).max(10),
});

/** A Query before defaults: any field may be missing. */
// Do not inject defaults into a refinement patch (Zod defaults inside optional fields).
export const queryInputSchema = queryFields.extend({
  additionalTalentIds: queryFields.shape.additionalTalentIds.removeDefault(),
  intent: queryFields.shape.intent.removeDefault(),
  connectionPreference: connectionPreferenceSchema,
  profile: profileSchema,
  condition: conditionSchema.nullable(),
  positions: queryFields.shape.positions.removeDefault(),
  groupConditions: queryFields.shape.groupConditions.removeDefault(),
  simultaneous: queryFields.shape.simultaneous.removeDefault(),
  roleSlots: queryFields.shape.roleSlots.removeDefault(),
  unverified: queryFields.shape.unverified.removeDefault(),
}).partial();
export type QueryInput = z.infer<typeof queryInputSchema>;

export function supportsPairHistory(q: QueryInput) {
  return q.intent === "rank" && (q.resultType !== "people" || q.anchorType === "talent" || q.anchorType === "project");
}

export function fixedIdea(q: Pick<QueryInput, "resultType" | "additionalTalentIds">) {
  return q.resultType === "ideas" && !!q.additionalTalentIds?.length;
}

export const outsideMusic = (type: z.infer<typeof projectTypeSchema>) =>
  type === "video_series" || type === "film" || type === "episode";

/** The fixed Talent is part of the final group but is never a Candidate. */
export function openPlaces(q: { groupSize: number; anchorType: AnchorType | null; resultType?: ResultType; additionalTalentIds?: string[] }) {
  if (fixedIdea(q)) return 0;
  return q.groupSize - Number(q.anchorType === "talent");
}

/** A complete Query that keeps rules 1, 2, 3, 4 and 6. Rule 7 needs Active Data: `findUnknownQueryIds`. */
export const querySchema = queryFields.superRefine((q, ctx) => {
  const issue = (path: keyof typeof q, message: string) =>
    ctx.addIssue({ code: "custom", path: [path], message });

  if ((q.anchorType === null) !== (q.anchorId === null)) {
    issue("anchorId", "rule 1: anchorType and anchorId are both null or both set");
  }
  if (q.simultaneous && (q.intent !== "rank" || (q.anchorType !== "project" && q.resultType !== "projects"))) {
    issue("simultaneous", "require openings only for a Project Anchor or Projects for Talents");
  }
  if (q.pairHistory && !supportsPairHistory(q)) {
    issue("pairHistory", "choose a ranked group, placement or people for a Talent or Project");
  }
  if (q.projectFacts && (q.intent !== "facts" || q.condition || q.additionalTalentIds.length || !q.includeExternal ||
      q.profile !== "auto" || q.goal !== "balanced" || [q.talentTypes, q.divisionIds, q.genreIds, q.audienceSegmentIds,
        q.skillIds, q.roles, q.platforms, q.energyLevels, q.communicationStyles, q.excludeTalentIds].some((v) => v.length))) {
    issue("projectFacts", "Project facts cannot be combined with casting or Talent filters");
  }
  if (q.intent === "facts" && (q.resultType !== (q.projectFacts ? "projects" : "people") || q.anchorType !== null ||
      q.periodStart !== null || q.budget !== null || q.collaboration !== "any" || q.connectionPreference !== "auto" ||
      q.projectType !== null || q.differentDivisions)) {
    issue("intent", "facts require a factual subject without casting constraints");
  }
  if (q.intent === "rank" && q.resultType === "projects" && (q.anchorType !== "talent" || q.differentDivisions)) {
    issue("resultType", "projects require a Talent Anchor without group constraints");
  }
  if (q.additionalTalentIds.length) {
    const ids = [q.anchorId, ...q.additionalTalentIds];
    if ((q.resultType !== "projects" && q.resultType !== "ideas") || new Set(ids).size !== ids.length ||
        q.additionalTalentIds.some((id) => q.excludeTalentIds.includes(id))) {
      issue("additionalTalentIds", "only projects or ideas accept additional Talents, all distinct and not excluded");
    }
  }
  if (fixedIdea(q)) {
    if (q.groupSize !== 1 + q.additionalTalentIds.length) issue("groupSize", "use exactly the named group for ideas");
    if (q.groupConditions.length) issue("groupConditions", "a fixed idea has no new members");
    if (q.nonMusic && q.projectType && !outsideMusic(q.projectType)) issue("projectType", "choose a non-musical format");
    if (q.ideaConstraints?.some((c) => c.kind === "note")) issue("ideaConstraints", "notes are for Pitch revisions only");
  } else if (q.ideaConstraints || q.nonMusic) issue("ideaConstraints", "requires a fixed Project Idea");
  if (q.resultType === "ideas" && q.anchorType !== "talent") {
    issue("resultType", "ideas require a Talent Anchor");
  }
  const places = openPlaces(q);
  if (q.positions.length && (!["groups", "ideas"].includes(q.resultType) || q.intent !== "rank" ||
      q.positions.length > places || q.roleSlots.length)) {
    issue("positions", "use one condition per new member of a group or idea, without roleSlots");
  }
  if (q.groupConditions.length && (q.intent !== "rank" || !["groups", "ideas"].includes(q.resultType) ||
      q.groupConditions.some((rule) => rule.count > places))) {
    issue("groupConditions", "count members only in ranked groups or ideas, up to the number of new members");
  }
  if (q.roleSlots.length && ((q.resultType !== "groups" && q.resultType !== "ideas") || q.roleSlots.length > places)) {
    issue("roleSlots", "assign at most one slot per new member");
  }
  if (q.resultType === "groups" && q.anchorType !== null && q.anchorType !== "talent" && q.anchorType !== "project") {
    issue("resultType", "rule 3: resultType groups is allowed only with no Anchor, a Talent Anchor or a Project Anchor");
  }
  if ((q.periodStart === null) !== (q.periodEnd === null)) {
    issue("periodEnd", "rule 4: periodStart and periodEnd are both null or both set");
  } else if (q.periodStart !== null && q.periodEnd !== null && q.periodStart > q.periodEnd) {
    issue("periodEnd", "rule 4: periodStart is after periodEnd");
  }
  if (q.anchorType === "talent" && q.anchorId !== null && q.excludeTalentIds.includes(q.anchorId)) {
    issue("excludeTalentIds", "rule 6: a Talent Anchor may not be in excludeTalentIds");
  }
});
export type Query = z.infer<typeof querySchema>;

/** The same Project Anchor and fixed group size for scoring and Pitch. */
export function projectPlacement(query: Query, projectId: string): Query {
  const count = 1 + query.additionalTalentIds.length;
  return { ...query, anchorType: "project", anchorId: projectId, additionalTalentIds: [],
    resultType: count === 1 ? "people" : "groups", groupSize: count === 3 ? 3 : 2 };
}

/** The two defaults that depend on the Anchor. Also used when the Anchor changes (rule 9). */
export function anchorDefaults(anchorType: AnchorType | null): {
  resultType: ResultType;
  goal: Goal;
} {
  const similar = anchorType === "project" || anchorType === "brand" || anchorType === "segment";
  return {
    resultType: anchorType === null ? "groups" : "people",
    goal: similar ? "similar_audience" : "balanced",
  };
}

/** Fills every missing field with its default. Does not validate: see `parseQuery`. */
export function fillQueryDefaults(input: QueryInput): Query {
  const anchorType = input.anchorType ?? null;
  const defaults: Query = {
    anchorType,
    anchorId: null,
    additionalTalentIds: [],
    ...anchorDefaults(anchorType),
    ...(input.resultType === "projects" && input.intent !== "facts" ? { goal: "similar_audience" as const } : {}),
    ...(input.intent === "facts" ? { resultType: input.projectFacts ? "projects" as const : "people" as const } : {}),
    intent: "rank",
    condition: null,
    profile: "auto",
    connectionPreference: "auto",
    positions: [],
    groupConditions: [],
    simultaneous: false,
    roleSlots: [],
    unverified: [],
    groupSize: fixedIdea(input) && input.additionalTalentIds?.length === 2 ? 3 : 2,
    periodStart: null,
    periodEnd: null,
    collaboration: "any",
    differentDivisions: false,
    includeExternal: true,
    talentTypes: [],
    divisionIds: [],
    genreIds: [],
    audienceSegmentIds: [],
    skillIds: [],
    roles: [],
    platforms: [],
    energyLevels: [],
    communicationStyles: [],
    projectType: null,
    budget: null,
    excludeTalentIds: [],
    limit: 10,
  };
  // Only a missing field takes its default; a present value is kept as it is.
  const given = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
  return { ...defaults, ...given };
}

export type ParsedQuery =
  | { success: true; query: Query }
  | { success: false; issues: string[] };

const messages = (error: z.ZodError): string[] =>
  error.issues.map((i) => (i.path.length > 0 ? `${i.path.join(".")}: ${i.message}` : i.message));

/** Unknown input to a complete, valid Query: defaults first, then the rules (rule 9). */
export function parseQuery(input: unknown): ParsedQuery {
  const partial = queryInputSchema.safeParse(input);
  if (!partial.success) return { success: false, issues: messages(partial.error) };
  const full = querySchema.safeParse(fillQueryDefaults(partial.data));
  if (!full.success) return { success: false, issues: messages(full.error) };
  return { success: true, query: full.data };
}

type Ids = readonly { id: string }[];

/** The lists rule 7 checks ids against. Active Data has this shape, and so does `/api/meta`. */
export type QueryIdLists = {
  talents: Ids;
  projects: Ids;
  brands: Ids;
  genres: Ids;
  audienceSegments: Ids;
  skills: Ids;
  divisions: Ids;
};

/** Rule 7: every id of the Query that is not in Active Data, as `field: id`. Empty when all exist. */
export function findUnknownQueryIds(query: Query, lists: QueryIdLists): string[] {
  const anchorList: Record<AnchorType, Ids> = {
    talent: lists.talents,
    project: lists.projects,
    brand: lists.brands,
    genre: lists.genres,
    segment: lists.audienceSegments,
  };
  const checks: [field: string, ids: readonly string[], list: Ids][] = [
    ["divisionIds", query.divisionIds, lists.divisions],
    ["genreIds", query.genreIds, lists.genres],
    ["audienceSegmentIds", query.audienceSegmentIds, lists.audienceSegments],
    ["skillIds", query.skillIds, lists.skills],
    ["excludeTalentIds", query.excludeTalentIds, lists.talents],
    ["additionalTalentIds", query.additionalTalentIds, lists.talents],
  ];
  if (query.projectFacts) {
    const { talentId, withTalentId, projectId } = query.projectFacts;
    if (talentId) checks.push(["projectFacts.talentId", [talentId], lists.talents]);
    if (withTalentId) checks.push(["projectFacts.withTalentId", [withTalentId], lists.talents]);
    if (projectId) checks.push(["projectFacts.projectId", [projectId], lists.projects]);
  }
  if (query.anchorType !== null && query.anchorId !== null) {
    checks.unshift(["anchorId", [query.anchorId], anchorList[query.anchorType]]);
  }
  const sources: Partial<Record<string, Ids>> = {
    talentId: lists.talents, divisionIds: lists.divisions, genreIds: lists.genres,
    audienceSegmentIds: lists.audienceSegments, skillIds: lists.skills,
  };
  for (const leaf of queryConditions(query).flatMap(leaves)) {
    if ("field" in leaf) {
      const source = sources[leaf.field];
      if (source) checks.push([leaf.field, [leaf.value], source]);
    } else {
      const { projectId, brandId, withTalentId } = leaf.history;
      if (projectId) checks.push(["projectId", [projectId], lists.projects]);
      if (brandId) checks.push(["brandId", [brandId], lists.brands]);
      if (withTalentId) checks.push(["withTalentId", [withTalentId], lists.talents]);
    }
  }
  return checks.flatMap(([field, ids, list]) => {
    const known = new Set(list.map((item) => item.id));
    return ids.filter((id) => !known.has(id)).map((id) => `${field}: ${id}`);
  });
}
