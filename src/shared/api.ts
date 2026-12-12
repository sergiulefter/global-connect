import { z } from "zod";
import { idSchema, projectTypeSchema, talentTypeSchema } from "./enums";
import { hiddenSchema, opportunitySchema, warningCodeSchema } from "./opportunity";
import { anchorTypeSchema, queryInputSchema, querySchema } from "./query";
import { audienceSegmentSchema, divisionSchema, genreSchema } from "./records";

// The answers of `GET /api/meta` and `POST /api/opportunities`
// (docs/01-architecture/api.md), for the API that builds them and the
// Interface that reads them.

const count = z.number().int().min(0);
/** `id`, `nameRo`, `nameEn`: a Genre, a Skill or a Brand Category. */
const namedSchema = genreSchema;

/** What the filters and the Anchor select need. */
export const metaSchema = z.strictObject({
  dataVersion: count,
  talents: z.array(
    z.strictObject({
      id: idSchema,
      name: z.string(),
      type: talentTypeSchema,
      divisionId: idSchema,
      isExternal: z.boolean(),
    }),
  ),
  projects: z.array(
    z.strictObject({ id: idSchema, title: z.string(), type: projectTypeSchema, parentId: idSchema.nullable() }),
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
});
export type Answer = z.infer<typeof answerSchema>;

export const languageSchema = z.enum(["ro", "en"]);
export type Language = z.infer<typeof languageSchema>;

/** The body of `POST /api/ai/interpret`: the question as typed. */
export const interpretBodySchema = z.strictObject({
  text: z.string().trim().min(1).max(500),
  language: languageSchema,
});

/** A name of the question that matched no Talent, Project or Brand. */
export const unknownNameWarningSchema = z.strictObject({
  code: z.literal("unknown_name"),
  params: z.strictObject({ name: z.string() }),
});

export const interpretAnswerSchema = z.strictObject({
  /** The complete Query, after defaults. */
  query: querySchema,
  warnings: z.array(unknownNameWarningSchema),
});
export type InterpretAnswer = z.infer<typeof interpretAnswerSchema>;

/** The body of `POST /api/ai/pitch`: one Opportunity as `/api/opportunities` returned it, and what it was returned for. */
export const pitchBodySchema = z.strictObject({
  opportunity: opportunitySchema,
  query: querySchema,
  dataVersion: count,
  language: languageSchema,
});
export type PitchBody = z.infer<typeof pitchBodySchema>;

/** The only model text the Interface shows (ai.md, Job 3). */
export const pitchSchema = z.strictObject({
  title: z.string().trim().min(1).max(60),
  text: z.string().trim().min(1).max(400),
  nextSteps: z.array(z.string().trim().min(1).max(100)).min(1).max(3),
});
export type Pitch = z.infer<typeof pitchSchema>;

export const pitchAnswerSchema = z.strictObject({ pitch: pitchSchema, cached: z.boolean() });
export type PitchAnswer = z.infer<typeof pitchAnswerSchema>;
