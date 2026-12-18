// Compară promptul Interpret construit din: data/seed, baza locală (Docker) și Neon.
// Read-only. Rulează din rădăcina repo-ului: npx tsx pregatire/explorare/tools/compare-prompts.ts
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { loadDataset } from "../../../src/server/db/seedFiles";
import { interpretSystemMessage } from "../../../src/server/ai/interpretPrompt";
import { today } from "../../../src/server/today";

const envUrl = (file: string) => readFileSync(file, "utf8").split(/\r?\n/).find((l) => l.startsWith("DATABASE_URL="))!.slice(13);
const h = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 12);

async function fromDb(url: string) {
  process.env.DATABASE_URL = url;
  const { openDb } = await import("../../../src/server/db/client");
  const { readStore } = await import("../../../src/server/db/readStore");
  const { db, close } = openDb();
  try { return await readStore(db); } finally { await close(); }
}

async function main() {
const date = today();
const seed = loadDataset("data/seed");
console.log("date", date);
console.log("seed  ", h(interpretSystemMessage(seed, date)), seed.talents.length, seed.projects.length);
for (const [name, file] of [["neon", ".env.cloud.local"]] as const) {
  const s = await fromDb(envUrl(file));
  console.log(name.padEnd(6), h(interpretSystemMessage(s.data, date)), s.data.talents.length, s.data.projects.length, "v" + s.dataVersion, "pending", s.pendingProposalCount);
}
}
main();
