import { z } from "zod";
import * as r from "./records";

// All Active Data as one object: one list per table, named as the files of
// `data/seed/`. This is what the Engine receives; the API fills it from the
// Store with one read per table.

export const activeDataSchema = z.strictObject({
  divisions: z.array(r.divisionSchema),
  genres: z.array(r.genreSchema),
  audienceSegments: z.array(r.audienceSegmentSchema),
  skills: z.array(r.skillSchema),
  brandCategories: z.array(r.brandCategorySchema),
  talents: z.array(r.talentSchema),
  talentGenres: z.array(r.talentGenreSchema),
  talentAudiences: z.array(r.talentAudienceSchema),
  talentSkills: z.array(r.talentSkillSchema),
  talentRoles: z.array(r.talentRoleSchema),
  talentPlatforms: z.array(r.talentPlatformSchema),
  unavailability: z.array(r.unavailabilitySchema),
  exclusivities: z.array(r.exclusivitySchema),
  restrictions: z.array(r.restrictionSchema),
  brands: z.array(r.brandSchema),
  brandAudiences: z.array(r.brandAudienceSchema),
  projects: z.array(r.projectSchema),
  projectTalents: z.array(r.projectTalentSchema),
  projectGenres: z.array(r.projectGenreSchema),
  projectAudiences: z.array(r.projectAudienceSchema),
  projectPlatforms: z.array(r.projectPlatformSchema),
  projectSkills: z.array(r.projectSkillSchema),
  projectRoles: z.array(r.projectRoleSchema),
});

export type ActiveData = z.infer<typeof activeDataSchema>;

/** The table names, in the order of docs/03-data/dataset-template.md. */
export const ACTIVE_DATA_TABLES = Object.keys(activeDataSchema.shape) as (keyof ActiveData)[];
