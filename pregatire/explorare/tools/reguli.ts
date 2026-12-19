// Linia de bază pentru ștergerea regulilor pe text din interpret*.ts. Rulează o listă de conversații prin
// interpret() + Engine, una câte una, și scrie ce a înțeles serverul. Read-only: nu scrie în Store.
//
//   npx tsx pregatire/explorare/tools/reguli.ts --cases reguli-cazuri.json --out out.json [--cache c.json] [--compare baza.json]
//   --fara-reguli trimite întrebarea direct la model, fără regulile dinainte de model și fără checkScope/sameEpisodeLimit.
//   --prepare încălzește întâi promptul (AGENTS.md regula 17). --only <text> rulează doar grupurile cu textul în nume.
//
// --date YYYY-MM-DD ține promptul unei zile trecute, ca să se potrivească răspunsurile din cache.
// Cazul: {"g": grup, "t": [[întrebare, așteptat?], ...]}. Turele unui caz sunt aceeași conversație; un refuz nu schimbă căutarea de pe ecran.
// Așteptat: {"r": ["price"]} refuz cu motiv ("*" = orice refuz sau pauză); {"q": {...}} câmpuri din Query (listele ca mulțimi);
// {"pf": [id, id], "k": [kinduri]} fapte despre proiecte; {"ids": [...]} exact acești oameni; {"n": 3} câte rezultate. O listă = oricare dintre ele.
// Cache-ul ține răspunsurile brute ale modelului, după cererea exactă (la temperatura 0 sunt identice).
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { loadDataset } from "../../../src/server/db/seedFiles";
import { interpret, interpretedSchema, interpretUserMessage, sameRequest, currentSearchFields } from "../../../src/server/ai/interpret";
import { refusal } from "../../../src/server/ai/interpretScope";
import { AiError } from "../../../src/server/ai/modelClient";
import type { ActiveData } from "../../../src/shared/activeData";
import type { InterpretResult } from "../../../src/shared/api";
import { interpretSystemMessage } from "../../../src/server/ai/interpretPrompt";
import { createModelClient } from "../../../src/server/ai/modelClient";
import { answerQuery } from "../../../src/app/api/opportunities/answer";
import { today } from "../../../src/server/today";
import type { Query } from "../../../src/shared/query";

type Expect = { r?: string[]; q?: Record<string, unknown>; pf?: string[]; k?: string[]; ids?: string[]; n?: number; na?: string };
type Case = { g: string; t: [string, (Expect | Expect[])?][] };
type Row = { g: string; i: string; q: string; pass: boolean | null; route: "regulă" | "model" | "model×2"; ms: number; result: string; query: unknown;
  warnings: string[]; notApplied?: string[]; n: number; ids: string[]; raw: string[] };

const here = "pregatire/explorare/tools/";
const args = process.argv.slice(2);
const opt = (f: string) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };
const env = Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l))
  .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
const cacheFile = opt("--cache");
const cache: Record<string, { text: string; ms: number }> = cacheFile && existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, "utf8")) : {};
let calls: { text: string; ms: number; hit: boolean }[] = [];
const content = (text: string) => { try { return String(JSON.parse(text).choices[0].message.content); } catch { return text.slice(0, 300); } };

const client = createModelClient({
  env: { ...process.env, ...env, MODEL_PROVIDER: "local", LOCAL_MODEL_MANAGER: "true" }, log: () => {},
  fetch: async (input, init) => {
    if (!String(input).endsWith("/chat/completions")) return fetch(input, init);
    const key = createHash("sha256").update(String(init?.body)).digest("hex").slice(0, 32);
    const known = cache[key];
    if (known) {
      calls.push({ ...known, hit: true });
      return new Response(known.text, { status: 200, headers: { "content-type": "application/json" } });
    }
    const start = performance.now();
    const res = await fetch(input, init);
    if (res.status !== 200) return res;
    const text = await res.text();
    const ms = Math.round(performance.now() - start);
    calls.push({ text, ms, hit: false });
    if (cacheFile) { cache[key] = { text, ms }; writeFileSync(cacheFile, JSON.stringify(cache)); }
    return new Response(text, { status: 200, headers: { "content-type": "application/json" } });
  },
});

// {"and":[x]} e același lucru cu x.
const single = (v: unknown): unknown => v && typeof v === "object" && "and" in v && Array.isArray(v.and) && v.and.length === 1 ? v.and[0] : v;
const set = (v: unknown) => Array.isArray(v) ? [...v].map((x) => JSON.stringify(x)).sort() : v;
function ok(e: Expect, row: Row, query: Query): boolean {
  const refusal = row.warnings.find((w) => w.startsWith("out_of_scope"));
  const paused = !!refusal || query.unverified.length > 0 || row.warnings.some((w) => w.startsWith("unknown_start"));
  if (e.r) return e.r.includes("*") ? paused : e.r.some((r) => refusal === `out_of_scope:${r}`);
  if (paused) return false;
  if (e.na && !row.notApplied?.some((n) => n.toLowerCase().includes(e.na!))) return false;
  if (e.n !== undefined && row.n !== e.n) return false;
  if (e.pf) {
    const f = query.projectFacts;
    return !!f && isDeepStrictEqual(set([f.talentId, ...(f.withTalentId ? [f.withTalentId] : [])]), set(e.pf)) && (!e.k || e.k.includes(f.kind));
  }
  if (e.ids && !isDeepStrictEqual(set(row.ids), set(e.ids))) return false;
  if (e.q) for (const [k, v] of Object.entries(e.q)) if (!isDeepStrictEqual(set(single(query[k as keyof Query])), set(v))) return false;
  return true;
}

/** Interpret fără pașii care citesc fraze înainte de model: doar modelul și schema lui. */
async function bare(question: string, data: ActiveData, date: string, system: string, current?: Query): Promise<InterpretResult> {
  const read = await client.callModel({ job: "interpret", system, sameRequest: sameRequest(question, data),
    user: interpretUserMessage(question, current && { ...current, pairHistory: undefined, connectionPreference: "auto" }),
    schema: interpretedSchema(data, question, current, date) }).catch((e: unknown) => {
    if (e instanceof AiError && e.code === "ai_invalid_output") return null;
    throw e;
  });
  if (!read) return refusal(question, "clarify");
  if (read.outOfScope) return refusal(question, read.reason);
  return { query: read.query, notApplied: read.notApplied, warnings: read.unknownNames.map((name) =>
    ({ code: name === read.unknownStart ? read.query.anchorType || read.standIn ? "stand_in" : "unknown_start" : "unknown_name", params: { name } })) as InterpretResult["warnings"] };
}

async function main() {
  const data = loadDataset("data/seed");
  const date = opt("--date") ?? today();
  const system = interpretSystemMessage(data, date);
  if (args.includes("--prepare")) for (let i = 0; i < 100; i++) {
    const state = await client.prepareModel("interpret", system);
    if (state === "ready") { console.log("prompt: ready"); break; }
    await new Promise((r) => setTimeout(r, 2500));
  }
  const cases: Case[] = (opt("--cases") ?? "reguli-cazuri.json").split(",").flatMap((f) => JSON.parse(readFileSync(here + f, "utf8")));
  const only = opt("--only");
  const rows: Row[] = [];
  for (const [c, { g, t }] of cases.entries()) {
    if (only && !g.includes(only)) continue;
    let current: Query | undefined;
    for (const [i, [q, expect]] of t.entries()) {
      calls = [];
      const row: Row = { g, i: `${c + 1}.${i + 1}`, q, pass: null, route: "regulă", ms: 0, result: "", query: null, warnings: [], n: 0, ids: [], raw: [] };
      try {
        const a = args.includes("--fara-reguli") ? await bare(q, data, date, system, current) : await interpret(q, data, date, client.callModel, system, current);
        row.query = currentSearchFields(a.query);
        row.warnings = a.warnings.map((w) => [w.code, ...Object.values(w.params ?? {})].join(":"));
        if (a.notApplied?.length) row.notApplied = a.notApplied;
        const stop = a.warnings.some((w) => w.code === "out_of_scope" || w.code === "unknown_start");
        if (!stop && !a.query.unverified.length) {
          const r = answerQuery(a.query, { data, dataVersion: -1 }, date);
          if (!r.ok) row.result = `Engine: ${r.message}`;
          else {
            const v = r.value;
            row.ids = v.projectFacts ? v.projectFacts.credits.map((x) => JSON.stringify(x).slice(0, 80)).sort() : v.facts ? v.facts.map((f) => f.talentId).sort()
              : v.opportunities.map((o) => [...o.members.map((m) => m.id), ...(o.project ? [o.project.id] : [])].join("+"));
            row.n = row.ids.length;
            row.result = v.projectFacts ? `proiecte:${row.n}` : v.facts ? `fapte:${row.n}` : `${a.query.resultType}:${row.n}`;
          }
        } else row.result = stop ? "refuz" : "pauză";
        if (!stop) current = a.query;
        if (expect) row.pass = (Array.isArray(expect) ? expect : [expect]).some((e) => ok(e, row, a.query));
      } catch (e) {
        row.result = `EROARE ${e instanceof Error ? e.message.slice(0, 200) : e}`;
        row.pass = false;
        if (/reached|unreachable|timeout|status \d|No answer|restarted/.test(row.result)) { console.log(row.result); writeFileSync(opt("--out") ?? "reguli-partial.json", JSON.stringify(rows, null, 1)); process.exit(2); }
      }
      row.route = calls.length === 0 ? "regulă" : calls.length === 1 ? "model" : "model×2";
      row.ms = calls.reduce((s, x) => s + x.ms, 0);
      row.raw = calls.map((x) => content(x.text));
      rows.push(row);
    }
  }
  const out = opt("--out");
  if (out) writeFileSync(here + out, JSON.stringify({ date, rows }, null, 1) + "\n");
  const judged = rows.filter((r) => r.pass !== null);
  const line = (r: Row) => `${r.pass === null ? "·" : r.pass ? "✓" : "✗"} ${r.i} [${r.g}] ${r.q}\n     ${r.route} ${r.result} ${r.warnings.join(" ")} ${r.notApplied ? `notApplied:${r.notApplied}` : ""} ${JSON.stringify(r.query)}`;
  const base = opt("--compare") && JSON.parse(readFileSync(here + opt("--compare"), "utf8")) as { rows: Row[] };
  if (base) {
    const key = (r: Row) => r.i + r.q;
    const before = new Map(base.rows.map((r) => [key(r), r]));
    let same = 0;
    for (const r of rows) {
      const b = before.get(key(r));
      const sig = (x: Row) => [x.result, x.warnings, x.ids, x.pass];
      if (b && isDeepStrictEqual(sig(b), sig(r))) { same++; continue; }
      console.log(`\n${b ? `ÎNAINTE ${line(b)}\n  ACUM ` : "NOU "}${line(r)}`);
    }
    console.log(`\n${same} la fel, ${rows.length - same} diferite`);
  } else for (const r of rows) if (r.pass !== true || args.includes("--all")) console.log(line(r));
  const groups = [...new Set(judged.map((r) => r.g))];
  console.log("\n" + groups.map((g) => { const x = judged.filter((r) => r.g === g); return `${g}: ${x.filter((r) => r.pass).length}/${x.length}`; }).join("\n"));
  const live = rows.filter((r) => r.route !== "regulă").map((r) => r.ms).sort((a, b) => a - b);
  console.log(`TOTAL ${judged.filter((r) => r.pass).length}/${judged.length}; ture: ${rows.length}; la model: ${live.length}; cu retry: ${rows.filter((r) => r.route === "model×2").length}; mediana ${live[live.length >> 1]} ms, p90 ${live[Math.floor(live.length * 0.9)]} ms`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
