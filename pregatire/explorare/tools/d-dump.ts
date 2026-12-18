// D: scoate datele Neon (read-only, readStore) într-un JSON, ca să lucrez offline. Nu scrie în Store.
import { readFileSync, writeFileSync } from "node:fs";
const envFile = (file: string) => Object.fromEntries(readFileSync(file, "utf8").split(/\r?\n/)
  .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
async function main() {
  process.env.DATABASE_URL = envFile(".env.cloud.local").DATABASE_URL;
  const { openDb } = await import("../../../src/server/db/client");
  const { readStore } = await import("../../../src/server/db/readStore");
  const { db, close } = openDb();
  try {
    const r = await readStore(db);
    writeFileSync(process.argv[2], JSON.stringify(r));
    console.log("dataVersion", r.dataVersion, Object.fromEntries(Object.entries(r.data).map(([k, v]) => [k, (v as unknown[]).length])));
  } finally { await close(); }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
