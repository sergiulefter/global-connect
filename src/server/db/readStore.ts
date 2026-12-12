import { getTableColumns, sql } from "drizzle-orm";
import { z } from "zod";
import { ACTIVE_DATA_TABLES, activeDataSchema, type ActiveData } from "../../shared/activeData";
import type { Db, DbOrTransaction } from "./client";
import * as schema from "./schema";

const revision = z.strictObject({
  transactionId: z.string(),
  dataVersion: z.number().int().nonnegative(),
  pendingProposalCount: z.number().int().nonnegative(),
});
export type StoreContent = { data: ActiveData; dataVersion: number; pendingProposalCount: number };

// Return each table as one JSON array. This keeps one read per table but
// avoids a network round trip and decoding individual pg rows for each one.
const lists = sql.join(ACTIVE_DATA_TABLES.map((name) => {
  const table = schema[name];
  const fields = Object.entries(getTableColumns(table)).map(([key, column]) => {
    // Match Date.toISOString() regardless of the database session's timezone.
    const value = key === "updatedAt"
      ? sql`to_char(${column} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`
      : column;
    return sql`${value} as ${sql.identifier(key)}`;
  });
  return sql`coalesce((
    select json_agg(records) from (select ${sql.join(fields, sql`, `)} from ${table}) records
  ), '[]'::json) as ${sql.identifier(name)}`;
}), sql`, `);

type Row = Record<string, unknown>;

/** A record by its id, a link by its pair. */
const keyOf = (row: Row): string => (typeof row.id === "string" ? row.id : Object.values(row).join("\u0000"));

/** Use JavaScript string order, independent of the database collation and insertion order. */
function parseData(row: unknown): ActiveData {
  const data = activeDataSchema.parse(row);
  for (const name of ACTIVE_DATA_TABLES) {
    const rows: Row[] = data[name];
    const keyed = rows.map((item): [string, Row] => [keyOf(item), item]);
    keyed.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    for (let i = 0; i < rows.length; i++) rows[i] = keyed[i][1];
  }
  return data;
}

/** Within an approval, each call must see the transaction's own latest changes. */
export async function readActiveData(tx: DbOrTransaction): Promise<ActiveData> {
  const [row] = (await tx.execute(sql`select ${lists}`)).rows;
  return parseData(row);
}

// Keep only validated Active Data, never a socket, Query result or pending
// count. Each Worker isolate serves one Store with a new pool per request.
// Local pools may refer to different Stores, so keep them separate.
type Snapshot = { data: ActiveData; dataVersion: number; transactionId: string };
const snapshots = new WeakMap<object, Snapshot>();

/** One statement sees an approval whole. xmin also distinguishes a reset to Data Version 1. */
export async function readStore(db: Db): Promise<StoreContent> {
  const key = globalThis.navigator?.userAgent === "Cloudflare-Workers" ? globalThis : db;
  const previous = snapshots.get(key);
  const [row] = (await db.execute(sql`
    select ${schema.meta.dataVersion} as "dataVersion", xmin::text as "transactionId",
      (select count(*)::int from ${schema.proposals} where ${schema.proposals.status} = 'pending') as "pendingProposalCount",
      case when ${schema.meta.dataVersion} = ${previous?.dataVersion ?? null}
             and xmin::text = ${previous?.transactionId ?? null}
        then null
        else (select row_to_json(snapshot) from (select ${lists}) snapshot)
      end as data
    from ${schema.meta}
  `)).rows;
  if (row === undefined) throw new Error("The Store has no Data Version: run `npm run db:seed`.");
  const { data: records, ...meta } = row;
  const { dataVersion, transactionId, pendingProposalCount } = revision.parse(meta);
  // A concurrent request may have replaced the snapshot while this one waited.
  const data = previous?.dataVersion === dataVersion && previous.transactionId === transactionId
    ? previous.data
    : parseData(records);
  if (snapshots.get(key) === previous && data !== previous?.data) {
    snapshots.set(key, { data, dataVersion, transactionId });
  }
  return { data, dataVersion, pendingProposalCount };
}
