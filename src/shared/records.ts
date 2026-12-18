import { z } from "zod";
import {
  ageBandSchema,
  communicationStyleSchema,
  dateSchema,
  energyLevelSchema,
  energyTypeSchema,
  geographySchema,
  genderSchema,
  idSchema,
  platformSchema,
  projectStatusSchema,
  projectTypeSchema,
  roleSchema,
  talentTypeSchema,
  timestampSchema,
  trendSchema,
} from "./enums";

// One schema per table of docs/01-architecture/data-model.md, in camelCase,
// as in `data/seed/` and in Active Data. Only the rules that one record can
// be checked against live here. Rules across records (ids that exist, unique
// names, Graph rules) belong to the seed.

const money = z.number().int().min(0).nullable();
const named = { id: idSchema, nameRo: z.string().min(1), nameEn: z.string().min(1) };
const sourced = { source: z.string().min(1), updatedAt: timestampSchema };

const endNotBeforeStart = {
  check: (r: { startDate: string; endDate: string | null }) =>
    r.endDate === null || r.endDate >= r.startDate,
  issue: { message: "endDate is before startDate", path: ["endDate"] },
};

export const divisionSchema = z.strictObject({ id: idSchema, name: z.string().min(1) });
/** The Division of every External Talent (glossary: "Colaboratori externi"). */
export const EXTERNAL_DIVISION_ID = "div_externi";
export const genreSchema = z.strictObject(named);
export const skillSchema = z.strictObject(named);
export const brandCategorySchema = z.strictObject(named);

export const audienceSegmentSchema = z.strictObject({
  ...named,
  ageBand: ageBandSchema,
  geography: geographySchema,
  interestRo: z.string().min(1),
  interestEn: z.string().min(1),
});

export const talentSchema = z.strictObject({
  id: idSchema,
  name: z.string().min(1),
  type: talentTypeSchema,
  gender: genderSchema.nullable().optional(),
  divisionId: idSchema,
  isExternal: z.boolean(),
  reach: money,
  reachTrend: trendSchema.nullable(),
  bio: z.string().max(300).nullable(),
  energyLevel: energyLevelSchema.nullable(),
  energyType: energyTypeSchema.nullable(),
  communicationStyle: communicationStyleSchema.nullable(),
  fee: money,
  ...sourced,
});

export const talentGenreSchema = z.strictObject({ talentId: idSchema, genreId: idSchema });
export const talentAudienceSchema = z.strictObject({ talentId: idSchema, segmentId: idSchema });
export const talentSkillSchema = z.strictObject({ talentId: idSchema, skillId: idSchema });
export const talentRoleSchema = z.strictObject({ talentId: idSchema, role: roleSchema });
export const talentPlatformSchema = z.strictObject({ talentId: idSchema, platform: platformSchema });

export const unavailabilitySchema = z
  .strictObject({
    id: idSchema,
    talentId: idSchema,
    startDate: dateSchema,
    endDate: dateSchema,
    reason: z.string().nullable(),
    ...sourced,
  })
  .refine(endNotBeforeStart.check, endNotBeforeStart.issue);

export const exclusivitySchema = z
  .strictObject({
    id: idSchema,
    talentId: idSchema,
    brandId: idSchema,
    startDate: dateSchema,
    endDate: dateSchema,
    ...sourced,
  })
  .refine(endNotBeforeStart.check, endNotBeforeStart.issue);

export const restrictionSchema = z
  .strictObject({
    id: idSchema,
    talentAId: idSchema,
    talentBId: idSchema,
    reason: z.string().min(1),
    ...sourced,
  })
  .refine((r) => r.talentAId < r.talentBId, {
    message: "talentAId must be the smaller id and differ from talentBId",
    path: ["talentBId"],
  });

export const projectSchema = z
  .strictObject({
    id: idSchema,
    title: z.string().min(1),
    type: projectTypeSchema,
    parentId: idSchema.nullable(),
    description: z.string().max(400).nullable(),
    status: projectStatusSchema,
    startDate: dateSchema,
    endDate: dateSchema.nullable(),
    brandId: idSchema.nullable(),
    budget: money,
    returningGuests: z.boolean(),
    ...sourced,
  })
  .refine(endNotBeforeStart.check, endNotBeforeStart.issue)
  .refine((p) => p.type !== "episode" || p.parentId !== null, {
    message: "an episode needs a Parent Project",
    path: ["parentId"],
  })
  .refine((p) => p.type !== "brand_campaign" || p.brandId !== null, {
    message: "a brand_campaign needs a Brand",
    path: ["brandId"],
  });

export const projectTalentSchema = z.strictObject({
  projectId: idSchema,
  talentId: idSchema,
  role: roleSchema,
});
export const projectGenreSchema = z.strictObject({ projectId: idSchema, genreId: idSchema });
export const projectAudienceSchema = z.strictObject({ projectId: idSchema, segmentId: idSchema });
export const projectPlatformSchema = z.strictObject({ projectId: idSchema, platform: platformSchema });
export const projectSkillSchema = z.strictObject({ projectId: idSchema, skillId: idSchema });
export const projectRoleSchema = z.strictObject({
  projectId: idSchema,
  role: roleSchema,
  count: z.number().int().min(1),
});

export const brandSchema = z.strictObject({
  id: idSchema,
  name: z.string().min(1),
  categoryId: idSchema,
  ...sourced,
});
export const brandAudienceSchema = z.strictObject({ brandId: idSchema, segmentId: idSchema });

export type Division = z.infer<typeof divisionSchema>;
export type Genre = z.infer<typeof genreSchema>;
export type Skill = z.infer<typeof skillSchema>;
export type BrandCategory = z.infer<typeof brandCategorySchema>;
export type AudienceSegment = z.infer<typeof audienceSegmentSchema>;
export type Talent = z.infer<typeof talentSchema>;
export type Unavailability = z.infer<typeof unavailabilitySchema>;
export type Exclusivity = z.infer<typeof exclusivitySchema>;
export type Restriction = z.infer<typeof restrictionSchema>;
export type Project = z.infer<typeof projectSchema>;
export type Brand = z.infer<typeof brandSchema>;
