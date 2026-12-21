import { openDb } from "./client";
import { readStore } from "./readStore";
import { loadDataset } from "./seedFiles";
import { seedDifferences } from "./seedParity";

async function verify() {
  const seed = loadDataset("data/seed");
  const { db, close } = openDb();
  try {
    const { data, dataVersion } = await readStore(db);
    const differences = seedDifferences(seed, data);
    if (differences.length) {
      console.table(differences);
      console.error(`Store version ${dataVersion} differs from data/seed. Stop before switching traffic.`);
      process.exitCode = 1;
      return;
    }
    console.log(`Store version ${dataVersion} matches all Active Data in data/seed.`);
  } finally {
    await close();
  }
}

verify().catch(() => {
  console.error("Seed verification failed. Check the target Store and Dataset before switching traffic.");
  process.exitCode = 1;
});
