import { join } from "node:path";
import { eq } from "drizzle-orm";
import { openDb } from "./client";
import { additions } from "./cumulative";
import { readActiveData } from "./readStore";
import { meta, proposals } from "./schema";
import { loadDataset } from "./seedFiles";
import { insertRows } from "./seedStore";

async function main() {
  const seed = loadDataset(join(process.cwd(), "data", "seed"));
  const apply = process.argv.slice(2).join(" ") === "--apply";
  const { db, close } = openDb();
  try {
    const version = await db.transaction(async (tx) => {
      const [current] = await tx.select().from(meta).where(eq(meta.id, 1)).for("update");
      if (!current) throw new Error("Missing Data Version.");
      const { rows, total } = additions(await readActiveData(tx), seed);
      console.log("New rows", total, Object.entries(rows).filter(([, list]) => list.length).map(([k,v]) => [k,v.length]));
      if (!total) return current.dataVersion;
      // Do not restore records deliberately removed after the original seed.
      if (await tx.$count(proposals, eq(proposals.status, "approved"))) {
        throw new Error("Reconcile approved Proposals with the cumulative Dataset before import.");
      }
      if (!apply) return current.dataVersion;
      await insertRows(tx, rows);
      if (additions(await readActiveData(tx), seed).total) throw new Error("Incomplete import.");
      const dataVersion = current.dataVersion + 1;
      await tx.update(meta).set({ dataVersion }).where(eq(meta.id, 1));
      return dataVersion;
    });
    console.log(apply ? "Committed" : "Preview only", "Data Version", version);
  } finally {
    await close();
  }
}

main().catch((error) => {
  console.error(error.cause ? "Database operation failed. Verify the Store before retrying." : error.message);
  process.exitCode = 1;
});
