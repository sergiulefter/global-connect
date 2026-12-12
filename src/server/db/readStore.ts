import { eq } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { ACTIVE_DATA_TABLES, activeDataSchema, type ActiveData } from "../../shared/activeData";
import type { Db, DbOrTransaction } from "./client";
import * as schema from "./schema";

// Reading the Store for one request: all Active Data, its Data Version and
// the number of pending Proposals, as they were at one moment.

export type StoreContent = { data: ActiveData; dataVersion: number; pendingProposalCount: number };

type Row = Record<string, unknown>;

const tableOf = (name: keyof ActiveData): PgTable => schema[name];

/** Active Data has `updatedAt` as text; the Store keeps it as a moment in time. */
const fromStore = (row: Row): Row =>
  row.updatedAt instanceof Date ? { ...row, updatedAt: row.updatedAt.toISOString() } : row;

/** A record by its id, a link by its pair. */
const keyOf = (row: Row): string => (typeof row.id === "string" ? row.id : Object.values(row).join("\u0000"));

/**
 * The order of rows in a table changes when a row is rewritten, and the
 * database orders text by its own collation. Sorted here, as JavaScript
 * compares strings, the lists are the same before and after any approval.
 */
const sorted = (rows: Row[]): Row[] => {
  const keyed = rows.map((row): [string, Row] => [keyOf(row), row]);
  return keyed.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, row]) => row);
};

/** One read per table. The caller gives the snapshot: a transaction that sees one moment. */
export async function readActiveData(tx: DbOrTransaction): Promise<ActiveData> {
  const lists: Record<string, Row[]> = {};
  for (const name of ACTIVE_DATA_TABLES) {
    lists[name] = sorted((await tx.select().from(tableOf(name))).map(fromStore));
  }
  // Parsed, so that a column the schemas do not know stops here and not inside the Engine.
  return activeDataSchema.parse(lists);
}

/** All in one snapshot: an approval that lands meanwhile is seen whole or not at all. */
export async function readStore(db: Db): Promise<StoreContent> {
  return db.transaction(
    async (tx) => {
      const data = await readActiveData(tx);
      const [meta] = await tx.select().from(schema.meta);
      if (meta === undefined) throw new Error("The Store has no Data Version: run `npm run db:seed`.");
      const pendingProposalCount = await tx.$count(schema.proposals, eq(schema.proposals.status, "pending"));
      return { data, dataVersion: meta.dataVersion, pendingProposalCount };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
