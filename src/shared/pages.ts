import { appearanceOnlySchema } from "./appearance";
import { z } from "zod";
import { dateSchema, idSchema, platformSchema, projectStatusSchema, projectTypeSchema, roleSchema, timestampSchema } from "./enums";
import { proposalSchema } from "./proposal";
import { audienceSegmentSchema, brandCategorySchema, brandSchema, divisionSchema, genreSchema, projectSchema, skillSchema, talentSchema } from "./records";

// The answers of the three page endpoints (docs/01-architecture/api.md;
// docs/02-ui/screens/pages.md). Each is the record with all its fields,
// then what the page lists. Everything beyond the record's own fields is
// calculated from Active Data when the page is asked for, never stored.

const count = z.number().int().min(0);
/** A name that is a link: a Talent or a Brand by `name`. */
const linkSchema = z.strictObject({ id: idSchema, name: z.string() });
/** What every item that is itself an (S) record carries, for its Source line. */
const sourced = { source: z.string(), updatedAt: timestampSchema };
const period = { startDate: dateSchema, endDate: dateSchema };
/** A Brand on a Talent page, with its Brand Category in both languages: the page is read with one GET. */
const brandWithCategory = { id: idSchema, name: z.string(), categoryId: idSchema, category: brandCategorySchema };

/** A Project in a list: a Brand's Projects, the children of a Project. */
const projectItemSchema = z.strictObject({
  id: idSchema,
  title: z.string(),
  type: projectTypeSchema,
  startDate: dateSchema,
  endDate: dateSchema.nullable(),
  status: projectStatusSchema,
  ...sourced,
});

export const talentPageSchema = z.strictObject({
  ...talentSchema.shape,
  division: divisionSchema,
  genres: z.array(genreSchema),
  audienceSegments: z.array(audienceSegmentSchema),
  skills: z.array(skillSchema),
  /** The Roles the Talent can play, in the order of data-model.md. */
  roles: z.array(roleSchema),
  platforms: z.array(platformSchema),
  /** The Talent's Project history, newest first. */
  projects: z.array(
    projectItemSchema.extend({
      parentId: idSchema.nullable(),
      lineup: z.boolean().optional(),
      appearanceOnly: appearanceOnlySchema.optional(),
      /** What the Talent did on the Project. */
      role: roleSchema,
      brand: linkSchema.nullable(),
      otherTalents: z.array(linkSchema),
    }),
  ),
  /** The Brands of the Talent's Projects, most Projects first. */
  brandsWorkedWith: z.array(z.strictObject({ ...brandWithCategory, projectCount: count })),
  /** Direct collaborators ordered by shared direct credit count. */
  collaborators: z.array(z.strictObject({ id: idSchema, name: z.string(), sharedProjectCount: count })),
  exclusivities: z.array(z.strictObject({ id: idSchema, brand: z.strictObject(brandWithCategory), ...period, ...sourced })),
  /** `talent` is the other Talent of the Restriction. */
  restrictions: z.array(z.strictObject({ id: idSchema, talent: linkSchema, reason: z.string(), ...sourced })),
  unavailability: z.array(z.strictObject({ id: idSchema, ...period, reason: z.string().nullable(), ...sourced })),
  /** The pending Proposals that name this Talent, newest first. */
  pendingProposals: z.array(proposalSchema),
});
export type TalentPage = z.infer<typeof talentPageSchema>;

export const projectPageSchema = z.strictObject({
  ...projectSchema.shape,
  /** The Parent Project. */
  parent: z.strictObject({ id: idSchema, title: z.string() }).nullable(),
  /** Its episodes or editions, newest first. */
  children: z.array(projectItemSchema),
  brand: linkSchema.nullable(),
  genres: z.array(genreSchema),
  /** The audience the Project aims at. */
  audienceSegments: z.array(audienceSegmentSchema),
  platforms: z.array(platformSchema),
  /** The Skills the Project needs. */
  requiredSkills: z.array(skillSchema),
  openRoles: z.array(z.strictObject({ role: roleSchema, count: z.number().int().min(1) })),
  /** The people on the Project. `source` and `updatedAt` are the Talent's: they stand behind `name` and `isExternal`. */
  talents: z.array(z.strictObject({ id: idSchema, name: z.string(), role: roleSchema, isExternal: z.boolean(), ...sourced })),
});
export type ProjectPage = z.infer<typeof projectPageSchema>;

export const brandPageSchema = z.strictObject({
  ...brandSchema.shape,
  /** The Brand Category. */
  category: brandCategorySchema,
  audienceSegments: z.array(audienceSegmentSchema),
  /** The Brand's campaigns: the Projects whose Brand it is, newest first. */
  projects: z.array(projectItemSchema),
  /** Everyone on those Projects, most Projects first. */
  talents: z.array(z.strictObject({ id: idSchema, name: z.string(), projectCount: count })),
  /** The Exclusivities this Brand holds. */
  exclusivities: z.array(z.strictObject({ id: idSchema, talent: linkSchema, ...period, ...sourced })),
});
export type BrandPage = z.infer<typeof brandPageSchema>;
