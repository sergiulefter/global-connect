import { sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { ACTIVE_DATA_TABLES, type ActiveData } from "../../shared/activeData";
import type { DbOrTransaction } from "./client";
import * as schema from "./schema";

// Writing the Dataset into the Store. Only seed and reset use this: every
// other change to Active Data is an approved Proposal.

/** The table of each list of Active Data. The names are the same on both sides. */
const TABLE_OF: Record<keyof ActiveData, PgTable> = schema;

/** Every table of the Store by name: Active Data, the Data Version and the Proposals. */
const ALL_TABLES: [string, PgTable][] = [
  ...ACTIVE_DATA_TABLES.map((name): [string, PgTable] => [name, TABLE_OF[name]]),
  ["meta", schema.meta],
  ["proposals", schema.proposals],
];

/**
 * The order in which the lists are written: a record after the records it
 * points to.
 */
const WRITE_ORDER: (keyof ActiveData)[] = [
  "divisions",
  "genres",
  "audienceSegments",
  "skills",
  "brandCategories",
  "brands",
  "brandAudiences",
  "talents",
  "talentGenres",
  "talentAudiences",
  "talentSkills",
  "talentRoles",
  "talentPlatforms",
  "unavailability",
  "exclusivities",
  "restrictions",
  "projects",
  "projectTalents",
  "projectGenres",
  "projectAudiences",
  "projectPlatforms",
  "projectSkills",
  "projectRoles",
];

type Row = Record<string, unknown>;

/** The Store keeps `updatedAt` as a moment in time; the files have it as text. */
const forStore = (row: Row): Row =>
  typeof row.updatedAt === "string" ? { ...row, updatedAt: new Date(row.updatedAt) } : row;

/** How many rows each table holds; only the tables that are not empty. */
export async function rowCounts(db: DbOrTransaction): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const [name, table] of ALL_TABLES) {
    const count = await db.$count(table);
    if (count > 0) counts[name] = count;
  }
  return counts;
}

/** Empties every table: Active Data, the Data Version and the Proposals. */
export async function emptyStore(db: DbOrTransaction): Promise<void> {
  const tables = ALL_TABLES.map(([, table]) => table);
  await db.execute(sql`TRUNCATE TABLE ${sql.join(tables, sql`, `)}`);
}

/** Writes the Dataset into empty tables and starts the Data Version at 1. */
export async function fillStore(db: DbOrTransaction, data: ActiveData): Promise<void> {
  for (const name of WRITE_ORDER) {
    let rows = (data[name] as Row[]).map(forStore);
    // A Parent Project is written before the Projects that point to it.
    if (name === "projects") rows = [...rows.filter((r) => r.parentId === null), ...rows.filter((r) => r.parentId !== null)];
    if (rows.length > 0) await db.insert(TABLE_OF[name]).values(rows);
  }
  await db.insert(schema.meta).values({ id: 1, dataVersion: 1 });
}
