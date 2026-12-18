// Agent F: cât durează citirea Store-ului (Neon) din laptop, doar citire. Rulare: npx tsx pregatire/explorare/tools/f-store-time.ts
import { readFileSync } from "node:fs";
import { answerQuery } from "../../../src/app/api/opportunities/answer";
import { fillQueryDefaults } from "../../../src/shared/query";
(async () => {
  const env = Object.fromEntries(readFileSync(".env.cloud.local", "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
  process.env.DATABASE_URL = env.DATABASE_URL;
  const { openDb } = await import("../../../src/server/db/client");
  const { readStore } = await import("../../../src/server/db/readStore");
  const { today } = await import("../../../src/server/today");
  const { db, close } = openDb();
  try {
    for (let i = 0; i < 4; i++) {
      const t = performance.now();
      const store = await readStore(db);
      const read = Math.round(performance.now() - t);
      const t2 = performance.now();
      answerQuery(fillQueryDefaults({ anchorType: "project", anchorId: "prj_a_fost_o_gluma", periodStart: "2027-01-01", periodEnd: "2027-01-31", roles: ["guest"] }), store, today());
      console.log(`readStore #${i + 1}: ${read} ms (${i === 0 ? "include conexiunea nouă" : "pool cald"}) | Engine+answerQuery: ${Math.round(performance.now() - t2)} ms`);
    }
  } finally { await close(); }
})().catch((e) => { console.error(String(e).slice(0, 200)); process.exitCode = 1; });
