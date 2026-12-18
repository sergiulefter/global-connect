// Agent B: date din Neon (read-only, readStore), cu cache în scratchpad. Nu scrie nimic în Store.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { ActiveData } from "../../../src/shared/activeData";
import { fillQueryDefaults, type Query, type QueryInput } from "../../../src/shared/query";
import { answerQuery } from "../../../src/app/api/opportunities/answer";
import type { Answer } from "../../../src/shared/api";

export const TODAY = "2026-12-18";
const CACHE = process.env.B_CACHE ?? "C:/Users/asus/AppData/Local/Temp/claude/s/727321520053/scratchpad/neon-v8.json";

const envFile = (file: string) => Object.fromEntries(readFileSync(file, "utf8").split(/\r?\n/)
  .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));

export async function loadData(): Promise<{ data: ActiveData; dataVersion: number }> {
  if (existsSync(CACHE)) return JSON.parse(readFileSync(CACHE, "utf8"));
  process.env.DATABASE_URL = envFile(".env.cloud.local").DATABASE_URL;
  const { openDb } = await import("../../../src/server/db/client");
  const { readStore } = await import("../../../src/server/db/readStore");
  const { db, close } = openDb();
  try {
    const s = await readStore(db);
    const out = { data: s.data, dataVersion: s.dataVersion };
    writeFileSync(CACHE, JSON.stringify(out));
    return out;
  } finally { await close(); }
}

export function q(input: QueryInput): Query { return fillQueryDefaults(input); }

export function run(query: Query, data: ActiveData, dataVersion = 8): Answer {
  const r = answerQuery(query, { data, dataVersion }, TODAY);
  if (!r.ok) throw new Error(r.message);
  return r.value;
}

export const names = (data: ActiveData) => {
  const t = new Map(data.talents.map((x) => [x.id, x.name]));
  const p = new Map(data.projects.map((x) => [x.id, x.title]));
  return { t: (id: string) => t.get(id) ?? id, p: (id: string) => p.get(id) ?? id };
};

export const pts = (o: Answer["opportunities"][number]) =>
  o.reasons.map((r) => `${r.component.slice(0, 4)}${r.applicable ? "" : "*"}:${r.points}/${r.maxPoints}`).join(" ");
