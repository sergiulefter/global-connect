import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import * as e from "../../shared/enums";

// The tables of docs/01-architecture/data-model.md. Column names are
// snake_case in the database and camelCase here, as in `data/seed/`.
// A rule that one row can break is also a constraint, so that no code path
// can store what the docs forbid.

/** The allowed values of a shared list, so that the database and the schemas cannot differ. */
const values = <T extends string>(list: { options: T[] }) => list.options as [T, ...T[]];

export const talentType = pgEnum("talent_type", values(e.talentTypeSchema));
export const projectType = pgEnum("project_type", values(e.projectTypeSchema));
export const projectStatus = pgEnum("project_status", values(e.projectStatusSchema));
export const role = pgEnum("role", values(e.roleSchema));
export const platform = pgEnum("platform", values(e.platformSchema));
export const energyLevel = pgEnum("energy_level", values(e.energyLevelSchema));
export const energyType = pgEnum("energy_type", values(e.energyTypeSchema));
export const communicationStyle = pgEnum("communication_style", values(e.communicationStyleSchema));
export const trend = pgEnum("trend", values(e.trendSchema));
export const ageBand = pgEnum("age_band", values(e.ageBandSchema));
export const geography = pgEnum("geography", values(e.geographySchema));
export const proposalAction = pgEnum("proposal_action", values(e.proposalActionSchema));
export const proposalEntity = pgEnum("proposal_entity", values(e.proposalEntitySchema));
export const proposalStatus = pgEnum("proposal_status", values(e.proposalStatusSchema));
export const proposalOrigin = pgEnum("proposal_origin", values(e.proposalOriginSchema));

const id = () => text("id").primaryKey();
const moment = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const day = (name: string) => date(name, { mode: "string" });
const named = () => ({ id: id(), nameRo: text("name_ro").notNull(), nameEn: text("name_en").notNull() });
/** The two extra fields of the tables marked (S). */
const sourced = () => ({ source: text("source").notNull(), updatedAt: moment("updated_at").notNull() });

export const divisions = pgTable("divisions", { id: id(), name: text("name").notNull().unique() });
export const genres = pgTable("genres", named());
export const skills = pgTable("skills", named());
export const brandCategories = pgTable("brand_categories", named());
export const audienceSegments = pgTable("audience_segments", {
  ...named(),
  ageBand: ageBand("age_band").notNull(),
  geography: geography("geography").notNull(),
  interestRo: text("interest_ro").notNull(),
  interestEn: text("interest_en").notNull(),
});

export const talents = pgTable(
  "talents",
  {
    id: id(),
    name: text("name").notNull().unique(),
    type: talentType("type").notNull(),
    gender: text("gender", { enum: values(e.genderSchema) }),
    divisionId: text("division_id").notNull().references(() => divisions.id),
    isExternal: boolean("is_external").notNull().default(false),
    reach: integer("reach"),
    reachTrend: trend("reach_trend"),
    bio: text("bio"),
    energyLevel: energyLevel("energy_level"),
    energyType: energyType("energy_type"),
    communicationStyle: communicationStyle("communication_style"),
    fee: integer("fee"),
    ...sourced(),
  },
  (t) => [
    check("talents_gender", sql`${t.gender} in ('female', 'male', 'non_binary')`),
    check("talents_reach", sql`${t.reach} >= 0`),
    check("talents_fee", sql`${t.fee} >= 0`),
    check("talents_bio", sql`char_length(${t.bio}) <= 300`),
  ],
);

// Deleting a Talent or a Project also deletes its rows in the tables that
// point to it (data-model.md, "Deleting").
const talentRef = (name = "talent_id") =>
  text(name).notNull().references(() => talents.id, { onDelete: "cascade" });
const projectRef = () => text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" });
const genreRef = () => text("genre_id").notNull().references(() => genres.id);
const segmentRef = () => text("segment_id").notNull().references(() => audienceSegments.id);
const skillRef = () => text("skill_id").notNull().references(() => skills.id);

export const talentGenres = pgTable("talent_genres", { talentId: talentRef(), genreId: genreRef() }, (t) => [
  primaryKey({ columns: [t.talentId, t.genreId] }),
]);
export const talentAudiences = pgTable("talent_audiences", { talentId: talentRef(), segmentId: segmentRef() }, (t) => [
  primaryKey({ columns: [t.talentId, t.segmentId] }),
]);
export const talentSkills = pgTable("talent_skills", { talentId: talentRef(), skillId: skillRef() }, (t) => [
  primaryKey({ columns: [t.talentId, t.skillId] }),
]);
export const talentRoles = pgTable("talent_roles", { talentId: talentRef(), role: role("role").notNull() }, (t) => [
  primaryKey({ columns: [t.talentId, t.role] }),
]);
export const talentPlatforms = pgTable(
  "talent_platforms",
  { talentId: talentRef(), platform: platform("platform").notNull() },
  (t) => [primaryKey({ columns: [t.talentId, t.platform] })],
);

export const unavailability = pgTable(
  "unavailability",
  {
    id: id(),
    talentId: talentRef(),
    startDate: day("start_date").notNull(),
    endDate: day("end_date").notNull(),
    reason: text("reason"),
    ...sourced(),
  },
  (t) => [check("unavailability_dates", sql`${t.endDate} >= ${t.startDate}`)],
);

export const brands = pgTable("brands", {
  id: id(),
  name: text("name").notNull().unique(),
  categoryId: text("category_id").notNull().references(() => brandCategories.id),
  ...sourced(),
});
const brandRef = () => text("brand_id").notNull().references(() => brands.id);
export const brandAudiences = pgTable("brand_audiences", { brandId: brandRef(), segmentId: segmentRef() }, (t) => [
  primaryKey({ columns: [t.brandId, t.segmentId] }),
]);

export const exclusivities = pgTable(
  "exclusivities",
  { id: id(), talentId: talentRef(), brandId: brandRef(), startDate: day("start_date").notNull(), endDate: day("end_date").notNull(), ...sourced() },
  (t) => [check("exclusivities_dates", sql`${t.endDate} >= ${t.startDate}`)],
);

export const restrictions = pgTable(
  "restrictions",
  { id: id(), talentAId: talentRef("talent_a_id"), talentBId: talentRef("talent_b_id"), reason: text("reason").notNull(), ...sourced() },
  // "C" compares bytes, as JavaScript compares ids. The collation of the
  // database orders `tal_alex_velea` after `tal_alexandru_ion` and would turn
  // away a Restriction the rest of the app accepts. `db:push` replaces a check
  // only when its name changes, hence a name of its own.
  (t) => [check("restrictions_byte_order", sql`${t.talentAId} < ${t.talentBId} COLLATE "C"`)],
);

export const projects = pgTable(
  "projects",
  {
    id: id(),
    title: text("title").notNull(),
    type: projectType("type").notNull(),
    // A child that is not an episode outlives its Parent Project; episodes are
    // deleted with it by the code that deletes the Project.
    parentId: text("parent_id").references((): AnyPgColumn => projects.id, { onDelete: "set null" }),
    description: text("description"),
    status: projectStatus("status").notNull(),
    startDate: day("start_date").notNull(),
    endDate: day("end_date"),
    brandId: text("brand_id").references(() => brands.id),
    budget: integer("budget"),
    returningGuests: boolean("returning_guests").notNull().default(false),
    ...sourced(),
  },
  (t) => [
    check("projects_dates", sql`${t.endDate} >= ${t.startDate}`),
    check("projects_budget", sql`${t.budget} >= 0`),
    check("projects_description", sql`char_length(${t.description}) <= 400`),
    check("projects_episode_parent", sql`${t.type} <> 'episode' OR ${t.parentId} IS NOT NULL`),
    check("projects_campaign_brand", sql`${t.type} <> 'brand_campaign' OR ${t.brandId} IS NOT NULL`),
  ],
);

export const projectTalents = pgTable(
  "project_talents",
  { projectId: projectRef(), talentId: talentRef(), role: role("role").notNull() },
  (t) => [primaryKey({ columns: [t.projectId, t.talentId] })],
);
export const projectGenres = pgTable("project_genres", { projectId: projectRef(), genreId: genreRef() }, (t) => [
  primaryKey({ columns: [t.projectId, t.genreId] }),
]);
export const projectAudiences = pgTable("project_audiences", { projectId: projectRef(), segmentId: segmentRef() }, (t) => [
  primaryKey({ columns: [t.projectId, t.segmentId] }),
]);
export const projectPlatforms = pgTable(
  "project_platforms",
  { projectId: projectRef(), platform: platform("platform").notNull() },
  (t) => [primaryKey({ columns: [t.projectId, t.platform] })],
);
export const projectSkills = pgTable("project_skills", { projectId: projectRef(), skillId: skillRef() }, (t) => [
  primaryKey({ columns: [t.projectId, t.skillId] }),
]);
export const projectRoles = pgTable(
  "project_roles",
  { projectId: projectRef(), role: role("role").notNull(), count: integer("count").notNull() },
  (t) => [primaryKey({ columns: [t.projectId, t.role] }), check("project_roles_count", sql`${t.count} >= 1`)],
);

/** One row. `id` exists only to make a second row impossible. */
export const meta = pgTable(
  "meta",
  { id: integer("id").primaryKey().default(1), dataVersion: integer("data_version").notNull().default(1) },
  (t) => [check("meta_one_row", sql`${t.id} = 1`)],
);

/** Not Active Data: what was asked for, and what a person decided. */
export const proposals = pgTable("proposals", {
  id: id(),
  action: proposalAction("action").notNull(),
  entity: proposalEntity("entity").notNull(),
  recordId: text("record_id"),
  before: jsonb("before"),
  after: jsonb("after"),
  summary: text("summary").notNull(),
  source: text("source").notNull(),
  reason: text("reason").notNull(),
  origin: proposalOrigin("origin").notNull(),
  status: proposalStatus("status").notNull().default("pending"),
  createdAt: moment("created_at").notNull(),
  decidedBy: text("decided_by"),
  decidedAt: moment("decided_at"),
});
