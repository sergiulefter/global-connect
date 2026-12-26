import { pitchConstraintsSchema } from "./pitchConstraints";
import { z } from "zod";
import { idSchema, projectTypeSchema, proposalActionSchema, proposalEntitySchema, talentTypeSchema } from "./enums";
import { capacitySchema, factsSchema, projectFactsSchema, hiddenSchema, ideaFormatsSchema, opportunitySchema, positionIssueSchema, warningCodeSchema } from "./opportunity";
import { proposalSchema, proposalValuesSchema, storedTextSchema } from "./proposal";
import { anchorTypeSchema, fillQueryDefaults, queryInputSchema, querySchema, type AnchorType, type Query } from "./query";
import { audienceSegmentSchema, divisionSchema, genreSchema } from "./records";

// The answers of `GET /api/meta` and `POST /api/opportunities`
// (docs/01-architecture/api.md), for the API that builds them and the
// Interface that reads them.

const count = z.number().int().min(0);
/** `id`, `nameRo`, `nameEn`: a Genre, a Skill or a Brand Category. */
const namedSchema = genreSchema;

/** What the filters, Anchor select and Globe need. */
export const metaSchema = z.strictObject({
  dataVersion: count,
  talents: z.array(
    z.strictObject({
      id: idSchema,
      name: z.string(),
      type: talentTypeSchema,
      divisionId: idSchema,
      isExternal: z.boolean(),
      reach: count.nullable(),
    }),
  ),
  projects: z.array(
    z.strictObject({ id: idSchema, title: z.string(), type: projectTypeSchema, parentId: idSchema.nullable(), brandId: idSchema.nullable(), talentIds: z.array(idSchema) }),
  ),
  brands: z.array(z.strictObject({ id: idSchema, name: z.string(), categoryId: idSchema })),
  divisions: z.array(divisionSchema),
  genres: z.array(namedSchema),
  skills: z.array(namedSchema),
  brandCategories: z.array(namedSchema),
  audienceSegments: z.array(audienceSegmentSchema),
  pendingProposalCount: count,
});
export type Meta = z.infer<typeof metaSchema>;

/** The body of `POST /api/opportunities`: a Query that may omit the fields that have defaults. */
export const opportunitiesBodySchema = z.strictObject({ query: queryInputSchema });

export const anchorSchema = z.strictObject({ type: anchorTypeSchema, id: idSchema, name: z.string() });
export type Anchor = z.infer<typeof anchorSchema>;

/** The answer to a Query: what the Engine found, and the Data Version it was found in. */
export const answerSchema = z.strictObject({
  /** The complete Query, after defaults. */
  query: querySchema,
  dataVersion: count,
  warnings: z.array(warningCodeSchema),
  hidden: hiddenSchema,
  anchor: anchorSchema.nullable(),
  opportunities: z.array(opportunitySchema),
  availabilityKnown: z.boolean().optional(),
  facts: factsSchema.optional(),
  projectFacts: projectFactsSchema.optional(),
  positionIssue: positionIssueSchema.optional(),
  capacity: capacitySchema.optional(),
  ideaFormats: ideaFormatsSchema.optional(),
});
export type Answer = z.infer<typeof answerSchema>;

/** Complete Query with defaults for an optional Anchor (`query-spec.md`). */
export function defaultQuery(anchorType: AnchorType | null = null, anchorId: string | null = null): Query {
  return fillQueryDefaults({ anchorType, anchorId });
}

export const languageSchema = z.enum(["ro", "en"]);
export type Language = z.infer<typeof languageSchema>;

/** The body of `POST /api/ai/interpret`: the question as typed, and the Query on screen it may refine. */
export const interpretBodySchema = z.strictObject({
  text: z.string().trim().min(1).max(500),
  language: languageSchema,
  current: querySchema.optional(),
});

/**
 * A name of the question that matched no Talent, Project or Brand
 * (`unknown_name`); the one the question starts from, with an Anchor that
 * stands in for it (`stand_in`) or without one (`unknown_start`).
 */
export const unknownNameWarningSchema = z.strictObject({
  code: z.enum(["unknown_name", "stand_in", "unknown_start"]),
  params: z.strictObject({ name: z.string() }),
});

export const scopeReasonSchema = z.enum(["past_projects", "one_talent", "clarify", "missing_episode", "missing_credits", "selection", "missing_context", "missing_podcast", "pair_history", "pair_period", "feasibility", "capacity", "price", "plan", "popularity", "chat", "campaign_brief", "idea_request",
  "pair_fit", "guest_credits", "collaboration_unit", "campaign_target", "opponent_fit", "producer_absence", "live_performance", "experience_measure", "collaborator_count"]);
export type ScopeReason = z.infer<typeof scopeReasonSchema>;

/** Most excerpts of `notApplied` and most Queries of `nearest` in one answer. */
export const NOT_APPLIED_MAX = 5;
export const NEAREST_MAX = 3;

export const interpretAnswerSchema = z.strictObject({
  /** The complete Query, after defaults. */
  query: querySchema,
  warnings: z.array(z.union([unknownNameWarningSchema, z.strictObject({
    code: z.literal("out_of_scope"), params: z.strictObject({
      name: z.never().optional(), reason: scopeReasonSchema.optional(),
    }),
  })])),
  /** Exact words of the question that no Filter can express. The Query runs without them. */
  notApplied: z.array(z.string().min(1)).max(NOT_APPLIED_MAX).default([]),
  /** Complete Queries offered next to a refusal. */
  nearest: z.array(querySchema).max(NEAREST_MAX).default([]),
});
export type InterpretAnswer = z.infer<typeof interpretAnswerSchema>;
/** The same answer inside the server, before the endpoint fills the empty lists. */
export type InterpretResult = Pick<InterpretAnswer, "query" | "warnings"> & Partial<InterpretAnswer>;

/** The only model text the Interface shows (ai.md, Job 3). */
/** The text of a Pitch is the idea: room for a format, how it works and who does what. */
export const PITCH_TEXT_MAX = 700;
/** Sentences in the text of a Pitch. */
export const PITCH_SENTENCES = { min: 2, max: 5 } as const;
/** A request typed to revise the idea of a card. */
export const PITCH_REQUEST_MAX = 200;

export const pitchSchema = z.strictObject({
  title: z.string().trim().min(1).max(60),
  text: z.string().trim().min(1).max(PITCH_TEXT_MAX),
});
export type Pitch = z.infer<typeof pitchSchema>;

/** The body of `POST /api/ai/pitch`: one Opportunity as `/api/opportunities` returned it, what it was returned for, and, to revise, the idea on screen and the request. */
export const pitchBodySchema = z.strictObject({
  opportunity: opportunitySchema,
  query: querySchema,
  dataVersion: count,
  language: languageSchema,
  revise: z.strictObject({ idea: pitchSchema, constraints: pitchConstraintsSchema.optional(), request: z.string().trim().min(1).max(PITCH_REQUEST_MAX) }).optional(),
});
export type PitchBody = z.infer<typeof pitchBodySchema>;

export const pitchAnswerSchema = z.strictObject({ pitch: pitchSchema, cached: z.boolean(), constraints: pitchConstraintsSchema.optional() });
export type PitchAnswer = z.infer<typeof pitchAnswerSchema>;

/** `GET /api/proposals?status=`: `decided` means approved or rejected. */
export const proposalListStatusSchema = z.enum(["pending", "decided"]);
export type ProposalListStatus = z.infer<typeof proposalListStatusSchema>;

const requiredText = storedTextSchema.trim().min(1);

/**
 * The body of `POST /api/proposals`. `after` is checked by the server
 * against the entity (`shared/proposal.ts`); `language` is the language of
 * the `summary` the server writes.
 */
export const proposalBodySchema = z.strictObject({
  action: proposalActionSchema,
  entity: proposalEntitySchema,
  recordId: idSchema.nullable().optional(),
  after: proposalValuesSchema.nullable().optional(),
  source: requiredText,
  reason: requiredText,
  language: languageSchema.default("ro"),
});
export type ProposalBody = z.infer<typeof proposalBodySchema>;

/** The body of `POST /api/proposals/{id}/decision`. `after`: the edited values, only with `approve`. */
export const decisionBodySchema = z
  .strictObject({
    decision: z.enum(["approve", "reject"]),
    after: proposalValuesSchema.optional(),
    language: languageSchema.default("ro"),
  })
  .refine((body) => body.decision === "approve" || body.after === undefined, {
    message: "only an approval can carry edited values",
    path: ["after"],
  });
export type DecisionBody = z.infer<typeof decisionBodySchema>;

export const proposalsAnswerSchema = z.strictObject({ proposals: z.array(proposalSchema) });
export type ProposalsAnswer = z.infer<typeof proposalsAnswerSchema>;

export const proposalAnswerSchema = z.strictObject({ proposal: proposalSchema });
export type ProposalAnswer = z.infer<typeof proposalAnswerSchema>;

/** The Proposal as decided, and the Data Version after the decision. */
export const decisionAnswerSchema = z.strictObject({ proposal: proposalSchema, dataVersion: count });
export type DecisionAnswer = z.infer<typeof decisionAnswerSchema>;

/** The body of `POST /api/ai/extract`: the text of the Edit Box. Its answer is `proposalsAnswerSchema`. */
export const extractBodySchema = z.strictObject({
  text: z.string().trim().min(1).max(4000),
  language: languageSchema,
});
