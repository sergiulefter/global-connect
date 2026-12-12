import { eq } from "drizzle-orm";
import type { ActiveData } from "../../shared/activeData";
import type { AnchorSummary, Meta } from "../../shared/api";
import type { Query } from "../../shared/query";
import type { DbOrTransaction } from "./client";
import * as schema from "./schema";

// Reading Active Data and Meta from the Store (docs/01-architecture/api.md).
// Nothing derived is stored; every call reads the current approved rows.

/** The Store returns `updatedAt` as a Date; Active Data holds ISO 8601 strings. */
const withIsoTimestamp = <T extends { updatedAt: Date }>(row: T): Omit<T, "updatedAt"> & { updatedAt: string } => ({
  ...row,
  updatedAt: row.updatedAt.toISOString(),
});

/** External division sits last so Disc sector colours stay stable across reads. */
const sortDivisions = <T extends { id: string; name: string }>(rows: T[]): T[] =>
  [...rows].sort((a, b) => {
    if (a.id === "div_externi" && b.id !== "div_externi") return 1;
    if (b.id === "div_externi" && a.id !== "div_externi") return -1;
    return a.name.localeCompare(b.name);
  });

const byName = <T extends { name: string }>(rows: T[]): T[] => [...rows].sort((a, b) => a.name.localeCompare(b.name));
const byTitle = <T extends { title: string }>(rows: T[]): T[] => [...rows].sort((a, b) => a.title.localeCompare(b.title));
const byId = <T extends { id: string }>(rows: T[]): T[] => [...rows].sort((a, b) => a.id.localeCompare(b.id));

/** Reads all 23 Active Data tables and the current Data Version from PostgreSQL. */
export async function readActiveData(db: DbOrTransaction): Promise<{ data: ActiveData; dataVersion: number }> {
  const [
    metaRows,
    divisions,
    genres,
    audienceSegments,
    skills,
    brandCategories,
    talents,
    talentGenres,
    talentAudiences,
    talentSkills,
    talentRoles,
    talentPlatforms,
    unavailability,
    exclusivities,
    restrictions,
    brands,
    brandAudiences,
    projects,
    projectTalents,
    projectGenres,
    projectAudiences,
    projectPlatforms,
    projectSkills,
    projectRoles,
  ] = await Promise.all([
    db.select().from(schema.meta),
    db.select().from(schema.divisions),
    db.select().from(schema.genres),
    db.select().from(schema.audienceSegments),
    db.select().from(schema.skills),
    db.select().from(schema.brandCategories),
    db.select().from(schema.talents),
    db.select().from(schema.talentGenres),
    db.select().from(schema.talentAudiences),
    db.select().from(schema.talentSkills),
    db.select().from(schema.talentRoles),
    db.select().from(schema.talentPlatforms),
    db.select().from(schema.unavailability),
    db.select().from(schema.exclusivities),
    db.select().from(schema.restrictions),
    db.select().from(schema.brands),
    db.select().from(schema.brandAudiences),
    db.select().from(schema.projects),
    db.select().from(schema.projectTalents),
    db.select().from(schema.projectGenres),
    db.select().from(schema.projectAudiences),
    db.select().from(schema.projectPlatforms),
    db.select().from(schema.projectSkills),
    db.select().from(schema.projectRoles),
  ]);

  const dataVersion = metaRows[0]?.dataVersion;
  if (dataVersion === undefined) {
    throw new Error("The Store has no meta row. Run `npm run db:seed` first.");
  }

  const data: ActiveData = {
    divisions: sortDivisions(divisions),
    genres: byId(genres),
    audienceSegments: byId(audienceSegments),
    skills: byId(skills),
    brandCategories: byId(brandCategories),
    talents: talents.map(withIsoTimestamp),
    talentGenres,
    talentAudiences,
    talentSkills,
    talentRoles,
    talentPlatforms,
    unavailability: unavailability.map(withIsoTimestamp),
    exclusivities: exclusivities.map(withIsoTimestamp),
    restrictions: restrictions.map(withIsoTimestamp),
    brands: brands.map(withIsoTimestamp),
    brandAudiences,
    projects: projects.map(withIsoTimestamp),
    projectTalents,
    projectGenres,
    projectAudiences,
    projectPlatforms,
    projectSkills,
    projectRoles,
  };

  return { data, dataVersion };
}

/** Reads the summary lists and counts for `GET /api/meta`. */
export async function readMeta(db: DbOrTransaction): Promise<Meta> {
  const [
    metaRows,
    talents,
    projects,
    brands,
    divisions,
    genres,
    skills,
    brandCategories,
    audienceSegments,
    pendingProposalCount,
  ] = await Promise.all([
    db.select().from(schema.meta),
    db
      .select({
        id: schema.talents.id,
        name: schema.talents.name,
        type: schema.talents.type,
        divisionId: schema.talents.divisionId,
        isExternal: schema.talents.isExternal,
        reach: schema.talents.reach,
      })
      .from(schema.talents),
    db
      .select({
        id: schema.projects.id,
        title: schema.projects.title,
        type: schema.projects.type,
        parentId: schema.projects.parentId,
      })
      .from(schema.projects),
    db
      .select({
        id: schema.brands.id,
        name: schema.brands.name,
        categoryId: schema.brands.categoryId,
      })
      .from(schema.brands),
    db.select().from(schema.divisions),
    db.select().from(schema.genres),
    db.select().from(schema.skills),
    db.select().from(schema.brandCategories),
    db.select().from(schema.audienceSegments),
    db.$count(schema.proposals, eq(schema.proposals.status, "pending")),
  ]);

  const dataVersion = metaRows[0]?.dataVersion;
  if (dataVersion === undefined) {
    throw new Error("The Store has no meta row. Run `npm run db:seed` first.");
  }

  return {
    dataVersion,
    talents: byName(talents),
    projects: byTitle(projects),
    brands: byName(brands),
    divisions: sortDivisions(divisions),
    genres: byId(genres),
    skills: byId(skills),
    brandCategories: byId(brandCategories),
    audienceSegments: byId(audienceSegments),
    pendingProposalCount,
  };
}

/** Builds the `anchor` summary returned by `POST /api/opportunities`. */
export function anchorSummary(query: Query, data: ActiveData): AnchorSummary | null {
  if (query.anchorType === null || query.anchorId === null) return null;
  const id = query.anchorId;
  let name: string | undefined;
  switch (query.anchorType) {
    case "talent":
      name = data.talents.find((t) => t.id === id)?.name;
      break;
    case "project":
      name = data.projects.find((p) => p.id === id)?.title;
      break;
    case "brand":
      name = data.brands.find((b) => b.id === id)?.name;
      break;
    case "genre":
      name = data.genres.find((g) => g.id === id)?.nameRo;
      break;
    case "segment":
      name = data.audienceSegments.find((s) => s.id === id)?.nameRo;
      break;
  }
  return { type: query.anchorType, id, name: name ?? id };
}
