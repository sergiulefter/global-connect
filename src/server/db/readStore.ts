import { sql } from "drizzle-orm";
import { ACTIVE_DATA_TABLES, activeDataSchema, type ActiveData } from "../../shared/activeData";
import type { DbOrTransaction } from "./client";
import { createReader, sorted, tableList } from "./snapshot";

export type StoreContent = { data: ActiveData; dataVersion: number; pendingProposalCount: number };

const lists = sql.join(ACTIVE_DATA_TABLES.map((name) => tableList(name)), sql`, `);

/** Within an approval, each call must see the transaction's own latest changes. */
export async function readActiveData(tx: DbOrTransaction): Promise<ActiveData> {
  const [row] = (await tx.execute(sql`select ${lists}`)).rows;
  return sorted(activeDataSchema.parse(row));
}

export const readStore = createReader(lists, activeDataSchema);
