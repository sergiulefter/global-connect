import { getTableColumns, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { ActiveData } from "../../shared/activeData";
import type { Db } from "./client";
import * as schema from "./schema";

const revision = z.strictObject({
  transactionId: z.string(),
  dataVersion: z.number().int().nonnegative(),
  pendingProposalCount: z.number().int().nonnegative(),
});
// Return each table as one JSON array. This keeps one read per table but
// avoids a network round trip and decoding individual pg rows for each one.
export function tableList(name: keyof ActiveData, keys?: readonly string[]) {
  const table = schema[name];
  const columns = Object.entries(getTableColumns(table));
  const fields = columns.filter(([key]) => !keys || keys.includes(key)).map(([key, column]) => {
    // Match Date.toISOString() regardless of the database session's timezone.
    const value = key === "updatedAt"
      ? sql`to_char(${column} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`
      : column;
    return sql`${value} as ${sql.identifier(key)}`;
  });
  return sql`coalesce((
    select json_agg(records) from (select ${sql.join(fields, sql`, `)} from ${table}) records
  ), '[]'::json) as ${sql.identifier(name)}`;
}

type Row = Record<string, unknown>;

/** A record by its id, a link by its pair. */
const keyOf = (row: Row): string => (typeof row.id === "string" ? row.id : Object.values(row).join("\u0000"));

/** Use JavaScript string order, independent of the database collation and insertion order. */
export function sorted<T extends Record<string, Row[]>>(data: T): T {
  for (const rows of Object.values(data)) {
    const keyed = rows.map((item): [string, Row] => [keyOf(item), item]);
    keyed.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    for (let i = 0; i < rows.length; i++) rows[i] = keyed[i][1];
  }
  return data;
}

// Keep each projection separate so a small read cannot populate the Engine's
// snapshot. Recheck the Data Version and pending count on every request.
type Snapshot<T> = { data: T; dataVersion: number; transactionId: string };

export function createReader<T extends Record<string, Row[]>>(projection: SQL, shape: z.ZodType<T>) {
  const snapshots = new WeakMap<object, Snapshot<T>>();
  return async (db: Db) => {
    // A Worker isolate serves one Store with a fresh pool per request.
    // Local pools may refer to different Stores. xmin distinguishes resets to version 1.
    const key = globalThis.navigator?.userAgent === "Cloudflare-Workers" ? globalThis : db;
    const previous = snapshots.get(key);
    const [row] = (await db.execute(sql`
      select ${schema.meta.dataVersion} as "dataVersion", xmin::text as "transactionId",
        (select count(*)::int from ${schema.proposals} where ${schema.proposals.status} = 'pending') as "pendingProposalCount",
        case when ${schema.meta.dataVersion} = ${previous?.dataVersion ?? null}
               and xmin::text = ${previous?.transactionId ?? null}
          then null
          else (select row_to_json(snapshot) from (select ${projection}) snapshot)
        end as data
      from ${schema.meta}
    `)).rows;
    if (row === undefined) throw new Error("The Store has no Data Version: run `npm run db:seed`.");
    const { data: records, ...meta } = row;
    const { dataVersion, transactionId, pendingProposalCount } = revision.parse(meta);
    // A concurrent request may have replaced the snapshot while this one waited.
    const data = previous?.dataVersion === dataVersion && previous.transactionId === transactionId
      ? previous.data
      : sorted(shape.parse(records));
    if (snapshots.get(key) === previous && data !== previous?.data) {
      snapshots.set(key, { data, dataVersion, transactionId });
    }
    return { data, dataVersion, pendingProposalCount };
  };
}
