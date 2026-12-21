import { join } from "node:path";
import { openDb } from "./client";
import { loadDataset } from "./seedFiles";
import { fillStore, rowCounts } from "./seedStore";

// `npm run db:seed`: loads `data/seed/*.json` into empty tables. A Dataset
// that breaks a rule of docs/01-architecture/data-model.md is refused before
// anything is written.

async function main(): Promise<void> {
  const data = loadDataset(join(process.cwd(), "data", "seed"));
  const { db, close } = openDb();
  try {
    const existing = await rowCounts(db);
    if (Object.keys(existing).length > 0) {
      const tables = Object.entries(existing).map(([name, count]) => `${name} (${count})`);
      throw new Error(`The tables are not empty: ${tables.join(", ")}.\nPreview cumulative additions with "npm run db:import".`);
    }
    await db.transaction((tx) => fillStore(tx, data));
    const counts = await rowCounts(db);
    console.log(`Seeded: ${counts.talents} Talents, ${counts.projects} Projects, ${counts.brands ?? 0} Brands; Data Version 1.`);
  } finally {
    await close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
