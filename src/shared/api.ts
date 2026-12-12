import { z } from "zod";
import { idSchema, projectTypeSchema, talentTypeSchema } from "./enums";
import { hiddenSchema, opportunitySchema, warningCodeSchema } from "./opportunity";
import { anchorTypeSchema, fillQueryDefaults, querySchema, type AnchorType, type Query } from "./query";
import { audienceSegmentSchema, brandCategorySchema, divisionSchema, genreSchema, skillSchema } from "./records";

// Response shapes of docs/01-architecture/api.md used by both the API and the Interface.

const count = z.number().int().min(0);

export const metaTalentSchema = z.strictObject({
  id: idSchema,
  name: z.string().min(1),
  type: talentTypeSchema,
  divisionId: idSchema,
  isExternal: z.boolean(),
  reach: count.nullable(),
});

export const metaProjectSchema = z.strictObject({
  id: idSchema,
  title: z.string().min(1),
  type: projectTypeSchema,
  parentId: idSchema.nullable(),
});

export const metaBrandSchema = z.strictObject({
  id: idSchema,
  name: z.string().min(1),
  categoryId: idSchema,
});

export const metaResponseSchema = z.strictObject({
  dataVersion: z.number().int().min(1),
  talents: z.array(metaTalentSchema),
  projects: z.array(metaProjectSchema),
  brands: z.array(metaBrandSchema),
  divisions: z.array(divisionSchema),
  genres: z.array(genreSchema),
  skills: z.array(skillSchema),
  brandCategories: z.array(brandCategorySchema),
  audienceSegments: z.array(audienceSegmentSchema),
  pendingProposalCount: count,
});
export type Meta = z.infer<typeof metaResponseSchema>;

export const anchorSummarySchema = z.strictObject({
  type: anchorTypeSchema,
  id: idSchema,
  name: z.string().min(1),
});
export type AnchorSummary = z.infer<typeof anchorSummarySchema>;

export const opportunitiesResponseSchema = z.strictObject({
  query: querySchema,
  dataVersion: z.number().int().min(1),
  warnings: z.array(warningCodeSchema),
  hidden: hiddenSchema,
  anchor: anchorSummarySchema.nullable(),
  opportunities: z.array(opportunitySchema),
});
export type Answer = z.infer<typeof opportunitiesResponseSchema>;

export const pitchSchema = z.strictObject({
  title: z.string().min(1),
  text: z.string().min(1),
  nextSteps: z.array(z.string().min(1)).max(3),
});
export type Pitch = z.infer<typeof pitchSchema>;

/** Complete Query with defaults for an optional Anchor (`query-spec.md`). */
export function defaultQuery(anchorType: AnchorType | null = null, anchorId: string | null = null): Query {
  return fillQueryDefaults({ anchorType, anchorId });
}
