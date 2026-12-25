import { appearanceOnlySchema } from "./appearance";
import { z } from "zod";
import {
  dateSchema,
  communicationStyleSchema,
  energyLevelSchema,
  energyTypeSchema,
  idSchema,
  platformSchema,
  projectTypeSchema,
  roleSchema,
  talentTypeSchema,
  trendSchema,
} from "./enums";
import { profileSchema } from "./condition";
import { goalSchema, pairKindSchema, pairPeriodSchema } from "./query";

// What the Engine returns: docs/01-architecture/engine.md step 5 and the
// `POST /api/opportunities` answer of docs/01-architecture/api.md.

/** The eight components, in the order of the score table. Reasons come in this order. */
export const COMPONENTS = [
  "audience",
  "connection",
  "skills",
  "roles",
  "genre",
  "experience",
  "platform",
  "home",
] as const;
export const componentSchema = z.enum(COMPONENTS);
export type Component = z.infer<typeof componentSchema>;

const count = z.number().int().min(0);

const reason = <C extends Component, P extends z.ZodType>(component: C, params: P) =>
  z.strictObject({
    component: z.literal(component),
    points: count,
    maxPoints: count,
    applicable: z.boolean(),
    params,
  });

export const reasonSchema = z.discriminatedUnion("component", [
  reason("audience", z.strictObject({ goal: goalSchema, sharedCount: count, totalCount: count })),
  reason(
    "connection",
    z.strictObject({ directPairs: count, viaPairs: count, unconnectedPairs: count }),
  ),
  reason(
    "skills",
    z.strictObject({ matchedSkillIds: z.array(idSchema), missingSkillIds: z.array(idSchema) }),
  ),
  reason("roles", z.strictObject({ matchedRoles: z.array(roleSchema) })),
  reason("genre", z.strictObject({ sharedCount: count })),
  reason(
    "experience",
    z.strictObject({
      projectType: projectTypeSchema.nullable(),
      withExperience: count,
      total: count,
      examples: z.array(z.strictObject({ talentId: idSchema, projectId: idSchema })).optional(),
    }),
  ),
  reason("platform", z.strictObject({ sharedPlatforms: z.array(platformSchema) })),
  reason("home", z.strictObject({ internalCount: count, total: count })),
]);
export type Reason = z.infer<typeof reasonSchema>;
export type ReasonOf<C extends Component> = Extract<Reason, { component: C }>;

export const connectionPathSchema = z.strictObject({
  fromId: idSchema,
  toId: idSchema,
  distance: z.union([z.literal(1), z.literal(2), z.null()]),
  /** Set for distance 2 only. */
  viaTalentId: idSchema.nullable(),
  /** The shared Project for distance 1; one Project per side, from first, for distance 2. */
  projectIds: z.array(idSchema),
});
export type ConnectionPath = z.infer<typeof connectionPathSchema>;

/** The Audience Segments one member brings. One item per member, in member order. */
export const audienceExpansionSchema = z.strictObject({
  talentId: idSchema,
  segmentIds: z.array(idSchema),
});
export type AudienceExpansion = z.infer<typeof audienceExpansionSchema>;

/** The Target's Roles one member can play. One item per member, in member order. */
export const memberFitsRolesSchema = z.strictObject({
  talentId: idSchema,
  roles: z.array(roleSchema),
});
export type MemberFitsRoles = z.infer<typeof memberFitsRolesSchema>;

const coded = <C extends string, P extends z.ZodType>(code: C, params: P) =>
  z.strictObject({ code: z.literal(code), params });

export const riskSchema = z.discriminatedUnion("code", [
  coded(
    "over_budget",
    z.strictObject({ talentIds: z.array(idSchema), totalFee: count, budget: z.number().int() }),
  ),
  coded(
    "brand_category_conflict",
    z.strictObject({
      talentIds: z.array(idSchema),
      brandIds: z.array(idSchema),
      categoryId: idSchema,
    }),
  ),
  coded("reach_gap", z.strictObject({ talentIds: z.array(idSchema) })),
  coded(
    "recent_collaboration",
    z.strictObject({ talentIds: z.array(idSchema), projectId: idSchema }),
  ),
]);
export type Risk = z.infer<typeof riskSchema>;

export const unknownSchema = z.discriminatedUnion("code", [
  coded("audience_missing", z.strictObject({ talentId: idSchema })),
  coded("fee_missing", z.strictObject({ talentId: idSchema })),
  coded("availability_not_checked", z.strictObject({})),
]);
export type Unknown = z.infer<typeof unknownSchema>;

export const memberSchema = z.strictObject({
  id: idSchema,
  name: z.string(),
  type: talentTypeSchema,
  divisionId: idSchema,
  divisionName: z.string(),
  isExternal: z.boolean(),
  reach: count.nullable(),
  reachTrend: trendSchema.nullable(),
  energyLevel: energyLevelSchema.nullable(),
  energyType: energyTypeSchema.nullable(),
  communicationStyle: communicationStyleSchema.nullable(),
  fee: count.nullable(),
});
export type Member = z.infer<typeof memberSchema>;

export const evidenceUrl = z.url({ protocol: /^https$/ }).refine((value) => {
  const url = new URL(value);
  return !url.username && !url.password;
});

const projectCreditSchema = z.strictObject({
  projectId: idSchema, type: projectTypeSchema, startDate: dateSchema, throughDate: dateSchema.optional(),
  sources: z.array(evidenceUrl),
  participants: z.array(z.strictObject({ talentId: idSchema, role: roleSchema })).min(1).max(2),
  appearanceOnly: appearanceOnlySchema.optional(),
  lineup: z.boolean(),
});
export type ProjectCredit = z.infer<typeof projectCreditSchema>;

export const opportunitySchema = z.strictObject({
  /** `people`: the Talent's id. `groups`: the member ids, ascending, joined with `+`. */
  id: z.string().min(1),
  ideaType: projectTypeSchema.optional(),
  project: z.strictObject({
    id: idSchema, title: z.string(), type: projectTypeSchema, status: z.enum(["active", "proposed"]),
    profile: profileSchema.exclude(["auto"]),
  }).optional(),
  score: z.number().int().min(0).max(100),
  members: z.array(memberSchema).min(1).max(3),
  fitsRoles: z.array(roleSchema),
  /** In Query order. A member can qualify for several rules. */
  positionTalentIds: z.array(idSchema).min(1).max(3).optional(),
  pairEvidence: z.array(z.strictObject({ kind: pairKindSchema, period: pairPeriodSchema.optional(), credits: z.array(projectCreditSchema) })).optional(),
  groupEvidence: z.array(z.strictObject({ talentIds: z.array(idSchema), unknownIds: z.array(idSchema) })).optional(),
  capacityWarning: z.enum(["unknown", "alternatives", "unmatched"]).optional(),
  assignments: z.array(z.strictObject({ talentId: idSchema, role: roleSchema })).optional(),
  /** Fits Roles per member when a group is scored against a Project. */
  memberFitsRoles: z.array(memberFitsRolesSchema).optional(),
  reasons: z.array(reasonSchema).length(COMPONENTS.length),
  connectionPaths: z.array(connectionPathSchema),
  audienceExpansion: z.array(audienceExpansionSchema),
  risks: z.array(riskSchema),
  unknowns: z.array(unknownSchema),
});
export type Opportunity = z.infer<typeof opportunitySchema>;

export function canPitch(o: Opportunity) {
  return !o.capacityWarning || o.capacityWarning === "unknown";
}

export const hiddenSchema = z.strictObject({
  unavailable: count,
  exclusivity: count,
  restriction: count,
});
export type Hidden = z.infer<typeof hiddenSchema>;

export const warningCodeSchema = z.enum(["anchor_unavailable", "campaign_history_unavailable"]);
export type WarningCode = z.infer<typeof warningCodeSchema>;

export const factsSchema = z.array(z.strictObject({
  collaboratorCount: z.int().nonnegative().optional(),
  talentId: idSchema,
  skillIds: z.array(idSchema),
  audienceSegmentIds: z.array(idSchema),
  credits: z.array(z.strictObject({
    projectId: idSchema, role: roleSchema, startDate: dateSchema, type: projectTypeSchema, lineup: z.boolean(),
    sources: z.array(evidenceUrl),
    appearanceOnly: appearanceOnlySchema.optional(),
    collaborators: z.array(z.strictObject({ talentId: idSchema, role: roleSchema })),
  })),
}));
export type Facts = z.infer<typeof factsSchema>;

const writerNames = z.array(z.string().trim().min(1).max(100));
const recordingSchema = z.strictObject({
  projectId: idSchema, startDate: dateSchema, sources: z.array(evidenceUrl),
  performers: z.array(idSchema), music: writerNames, lyrics: writerNames, writing: writerNames,
});
export type Recording = z.infer<typeof recordingSchema>;

export const projectFactsSchema = z.strictObject({
  recording: recordingSchema.optional(),
  credits: z.array(projectCreditSchema),
  lineups: z.array(projectCreditSchema),
  archive: z.array(projectCreditSchema),
  via: z.strictObject({ talentId: idSchema, credits: z.tuple([projectCreditSchema, projectCreditSchema]) }).optional(),
});
export type ProjectFacts = z.infer<typeof projectFactsSchema>;

export const positionIssueSchema = z.strictObject({
  reason: z.enum(["empty", "overlap", "pool", "combination"]),
  counts: z.array(z.int().nonnegative()).max(3),
  blocked: z.array(z.int().min(0).max(2)).max(3),
  // A top-level AND criterion whose removal increases the eligible pool.
  suggestion: z.strictObject({ position: z.int().min(0).max(2), criterion: z.int().nonnegative() }).optional(),
});
export type PositionIssue = z.infer<typeof positionIssueSchema>;

const openingSchema = z.strictObject({ role: roleSchema, count: z.int().positive() });
export const capacitySchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("project"), openings: z.array(openingSchema), missing: z.array(openingSchema), blocked: z.boolean(),
  }),
  z.strictObject({ kind: z.literal("projects"), unknown: count, incompatible: count }),
]);
export type Capacity = z.infer<typeof capacitySchema>;

const formatCredit = z.strictObject({
  count: z.int().positive(),
  lineup: z.boolean(),
  projectId: idSchema,
  role: roleSchema,
  startDate: dateSchema,
});
export const ideaFormatsSchema = z.array(formatCredit.extend({
  type: projectTypeSchema,
  supporters: z.array(formatCredit.extend({ talentId: idSchema })).min(1).max(3).optional(),
})).max(2);
export type IdeaFormat = z.infer<typeof ideaFormatsSchema>[number];

/** Shared by the Engine and the answer header, including an empty ranking. */
export function resolvedIdeaType(formats: IdeaFormat[]) {
  return formats[0]?.type ?? "video_series";
}

/** The Engine's whole answer. The API adds `query`, `dataVersion` and `anchor`. */
export const engineResultSchema = z.strictObject({
  opportunities: z.array(opportunitySchema),
  facts: factsSchema.optional(),
  projectFacts: projectFactsSchema.optional(),
  positionIssue: positionIssueSchema.optional(),
  capacity: capacitySchema.optional(),
  ideaFormats: ideaFormatsSchema.optional(),
  hidden: hiddenSchema,
  warnings: z.array(warningCodeSchema),
});
export type EngineResult = z.infer<typeof engineResultSchema>;
