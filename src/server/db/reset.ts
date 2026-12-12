import { join } from "node:path";
import { openDb } from "./client";
import { loadDataset } from "./seedFiles";
import { emptyStore, fillStore, rowCounts } from "./seedStore";

// `npm run db:reset`: empties all tables, then seeds. One transaction, so a
// reset that fails leaves the Store as it was. The Dataset is checked first:
// a broken Dataset never empties a working Store.

async function main(): Promise<void> {
  const data = loadDataset(join(process.cwd(), "data", "seed"));
  const { db, close } = openDb();
  try {
    await db.transaction(async (tx) => {
      await emptyStore(tx);
      await fillStore(tx, data);
    });
    const counts = await rowCounts(db);
    console.log(`Reset: ${counts.talents} Talents, ${counts.projects} Projects, ${counts.brands} Brands; no Proposals; Data Version 1.`);
  } finally {
    await close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
