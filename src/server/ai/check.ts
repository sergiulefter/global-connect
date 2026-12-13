import { existsSync } from "node:fs";
import { runEngine } from "../../engine/engine";
import { openDb } from "../db/client";
import { readStore } from "../db/readStore";
import { today } from "../today";
import { interpret } from "./interpret";
import { AiError, callModel, createModelClient, modelStatus } from "./modelClient";

// Opt-in venue check. No app timeout changes, generated results or Store writes.
async function check() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const { db, close } = openDb();
  try {
    const { data, dataVersion } = await readStore(db);
    const date = today();
    const status = await modelStatus();
    if (!status.reachable || !status.fastReachable) throw Error("Check model availability.");
    const initial = createModelClient({
      env: { ...process.env, AI_TIMEOUT_MS: "120000" }, fetch, log: console.info,
    });
    const first = await interpret("În ce proiect îl putem pune pe Alex Velea?", data, date, initial.callModel);
    if (first.query.resultType !== "projects" || first.query.anchorId !== "tal_alex_velea" || first.warnings.length ||
        !runEngine(first.query, data, date).opportunities[0]?.project) throw Error("Check Project placement.");
    const start = performance.now();
    const next = await interpret("Cine ar fi potrivit ca invitat în A fost o Glumă luna viitoare?", data, date, callModel);
    const elapsed = Math.round(performance.now() - start);
    if (next.query.resultType !== "people" || next.query.anchorId !== "prj_a_fost_o_gluma" ||
        next.warnings.length || !next.query.roles.includes("guest") || !runEngine(next.query, data, date).opportunities.length) {
      throw Error("Check demo casting.");
    }
    if ((await readStore(db)).dataVersion !== dataVersion || today() !== date) throw Error("Data or date changed. Repeat the check.");
    console.info({ provider: status.provider, date, dataVersion, warmInterpretMs: elapsed });
  } finally {
    await close();
  }
}

check().catch((error: unknown) => {
  console.error("AI check failed", error instanceof AiError ? error.code : "Check the Store, models and returned Queries.");
  process.exitCode = 1;
});
