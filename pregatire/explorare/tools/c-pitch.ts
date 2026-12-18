// Agent C: Pitch, exact ca ruta POST /api/ai/pitch (fără HTTP). Read-only: nu scrie nimic în Store.
//
// Rulare (din rădăcina repo-ului):
//   npx tsx pregatire/explorare/tools/c-pitch.ts --prepare                 (încălzește promptul Pitch și iese)
//   npx tsx pregatire/explorare/tools/c-pitch.ts --file pregatire/explorare/tools/c-cazuri.json
//   opțiuni: --facts-only (doar faptele trimise modelului, fără apel), --runs N (suprascrie `runs`)
// Fișierul JSON: [{ "name": "...", "query": QueryInput, "pick": 0 | ["tal_a","tal_b"], "language": "ro",
//                   "runs": 2, "revisions": [["Altă idee"], ["pe TikTok, 30 de secunde", "fără cântat"]] }]
// Fiecare lanț din `revisions` pornește de la Pitch-ul din prima rulare și trimite, ca pagina Ask
// (src/app/app/page.tsx, revisePitch + PitchRequests), ideea de pe ecran și constrângerile întoarse
// de versiunea anterioară. Cache-ul de Pitch e golit înaintea fiecărei rulări (variație la temperatura 0,7).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createModelClient, AiError } from "../../../src/server/ai/modelClient";
import { pitch, clearPitchCache } from "../../../src/server/ai/pitch";
import { PITCH_INSTRUCTIONS } from "../../../src/server/ai/pitchPrompt";
import { pitchFacts, PitchRefusal } from "../../../src/server/ai/pitchFacts";
import { answerQuery } from "../../../src/app/api/opportunities/answer";
import { currentSearchFields } from "../../../src/server/ai/interpret";
import { fillQueryDefaults, type QueryInput } from "../../../src/shared/query";
import { today as bucharestToday } from "../../../src/server/today";
import type { ActiveData } from "../../../src/shared/activeData";
import type { Pitch, PitchBody } from "../../../src/shared/api";
import type { PitchConstraint } from "../../../src/shared/pitchConstraints";

const args = process.argv.slice(2);
const flag = (f: string) => args.includes(f);
const opt = (f: string) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };
const CACHE = "C:/Users/asus/AppData/Local/Temp/claude/s/727321520053/scratchpad/c-neon.json";

const envFile = (file: string) => Object.fromEntries(readFileSync(file, "utf8").split(/\r?\n/)
  .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));

async function loadData(): Promise<{ data: ActiveData; dataVersion: number }> {
  if (existsSync(CACHE) && !flag("--fresh")) return JSON.parse(readFileSync(CACHE, "utf8"));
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

type Attempt = { ms: number; status: number; raw: string; retry: boolean; problems?: string; user: string };
const attempts: Attempt[] = [];
const logs: string[] = [];
const { DATABASE_URL: _ignored, ...localEnv } = envFile(".env.local");
const env = { ...process.env, ...localEnv, MODEL_PROVIDER: "local", LOCAL_MODEL_MANAGER: "true" };
Object.assign(process.env, { MODEL_PROVIDER: "local", LOCAL_MODEL_MANAGER: "true" });
const client = createModelClient({
  env, log: (line) => logs.push(line),
  fetch: async (input, init) => {
    const t = performance.now();
    const res = await fetch(input, init);
    if (String(input).endsWith("/chat/completions")) {
      let user = "";
      try { user = JSON.parse(String(init?.body)).messages[1].content; } catch { /* keep */ }
      const marker = "Your previous answer was rejected. Correct these errors and answer again with one JSON object only:\n";
      const retry = user.includes(marker);
      const text = await res.clone().text().catch(() => "");
      let raw = text;
      try { raw = JSON.parse(text).choices[0].message.content; } catch { /* keep */ }
      attempts.push({ ms: Math.round(performance.now() - t), status: res.status, raw, retry, user,
        ...(retry ? { problems: user.slice(user.indexOf(marker) + marker.length) } : {}) });
    }
    return res;
  },
});

async function prepare(): Promise<boolean> {
  const t = performance.now();
  for (;;) {
    const state = await client.prepareModel("pitch", PITCH_INSTRUCTIONS);
    const s = Math.round((performance.now() - t) / 1000);
    console.log(`prepare pitch: ${state} (${s} s)`);
    if (state === "ready") return true;
    if (s > 240) return false;
    await new Promise((r) => setTimeout(r, 2500));
  }
}

type Case = { name: string; query: QueryInput; pick?: number | string[]; language?: "ro" | "en"; runs?: number; revisions?: string[][] };

async function main() {
  const { data, dataVersion } = await loadData();
  const date = bucharestToday();
  console.log(JSON.stringify({ dataVersion, date, talents: data.talents.length, systemChars: PITCH_INSTRUCTIONS.length }));
  if (flag("--prepare")) { console.log(await prepare() ? "READY" : "NOT READY după 4 minute"); return; }
  const cases: Case[] = JSON.parse(readFileSync(opt("--file")!, "utf8"));
  const store = { data, dataVersion };
  if (!flag("--facts-only") && !(await prepare())) { console.log("STOP: promptul Pitch nu e ready"); return; }

  const call = async (body: PitchBody) => {
    attempts.length = 0; logs.length = 0;
    const t = performance.now();
    try {
      const answer = await pitch(body, store, date, client.callModel);
      return { ok: true as const, ms: Math.round(performance.now() - t), answer, attempts: [...attempts], log: [...logs] };
    } catch (e) {
      const error = e instanceof AiError || e instanceof PitchRefusal ? `${e.code}: ${e.message}` : String(e);
      return { ok: false as const, ms: Math.round(performance.now() - t), error, attempts: [...attempts], log: [...logs] };
    }
  };
  const print = (label: string, r: Awaited<ReturnType<typeof call>>) => {
    console.log(`\n--- ${label}: ${r.ok ? "OK" : "EȘEC"} total ${r.ms} ms, apeluri ${r.attempts.length}`);
    for (const [i, a] of r.attempts.entries()) {
      console.log(`  încercarea ${i + 1} (${a.ms} ms, status ${a.status}${a.retry ? ", retry" : ""})`);
      if (a.problems) console.log(`    respins pentru:\n      ${a.problems.split("\n").join("\n      ")}`);
      console.log(`    brut: ${a.raw.replace(/\n/g, " ")}`);
    }
    console.log(`  log: ${r.log.join(" | ").replace(/model=\S+ /, "")}`);
    if (r.ok) {
      console.log(`  FINAL titlu: ${r.answer.pitch.title}`);
      console.log(`  FINAL text:  ${r.answer.pitch.text}`);
      if (r.answer.constraints) console.log(`  constrângeri: ${JSON.stringify(r.answer.constraints)}`);
    } else console.log(`  EROARE: ${r.error}`);
  };

  for (const c of cases) {
    const language = c.language ?? "ro";
    const res = answerQuery(fillQueryDefaults(c.query), store, date);
    console.log(`\n\n======== ${c.name} ========`);
    if (!res.ok) { console.log("Engine error:", res.message); continue; }
    const answer = res.value;
    const opps = answer.opportunities;
    console.log(`query: ${JSON.stringify(currentSearchFields(answer.query))}`);
    console.log(`top: ${opps.slice(0, 5).map((o) => `${o.members.map((m) => m.name).join(" + ")} (${o.score})`).join(" | ")}`);
    const o = Array.isArray(c.pick)
      ? opps.find((x) => x.members.length === (c.pick as string[]).length && (c.pick as string[]).every((id) => x.members.some((m) => m.id === id)))
      : opps[c.pick ?? 0];
    if (!o) { console.log("Opportunity-ul cerut nu e în rezultat"); continue; }
    console.log(`ALES: ${o.members.map((m) => m.name).join(" + ")} (${o.score})${o.ideaType ? ` ideaType=${o.ideaType}` : ""}${o.project ? ` project=${o.project.title}` : ""}`);
    const body: PitchBody = { opportunity: o, query: answer.query, dataVersion, language };
    // Aceleași fapte ca pitch.ts (inclusiv rescrierea Query-ului pentru project/ideaType).
    const input: PitchBody = { ...body };
    if (o.project) { const { projectPlacement } = await import("../../../src/shared/query"); input.query = projectPlacement(body.query, o.project.id); }
    if (o.ideaType) input.query = { ...body.query, resultType: "groups", projectType: o.ideaType, ...(body.query.additionalTalentIds.length && { anchorType: null, anchorId: null }) };
    if (flag("--facts-only")) {
      try {
        const facts = pitchFacts(input, data, date);
        console.log(`\n[FAPTE (pitchFacts), ${facts.length} caractere]\n${facts}\n[/FAPTE]`);
      } catch (e) { console.log("pitchFacts:", String(e)); }
      continue;
    }
    const runs = Number(opt("--runs") ?? c.runs ?? 2);
    let first: Pitch | undefined; let firstConstraints: PitchConstraint[] | undefined;
    for (let i = 0; i < runs; i++) {
      clearPitchCache();
      const r = await call(body);
      if (i === 0 && r.attempts[0]) console.log(`\n[MESAJ USER trimis modelului, ${r.attempts[0].user.length} caractere]\n${r.attempts[0].user}\n[/MESAJ]`);
      print(`Pitch nou, rularea ${i + 1}`, r);
      if (r.ok && !first) { first = r.answer.pitch; firstConstraints = r.answer.constraints; }
    }
    for (const chain of c.revisions ?? []) {
      let idea = first; let constraints = firstConstraints ?? answer.query.ideaConstraints ?? [];
      if (!idea) { console.log("fără Pitch inițial, reviziile sar"); break; }
      console.log(`\n### Lanț de revizii: ${chain.map((x) => `„${x}”`).join(" → ")}`);
      for (const request of chain) {
        console.log(`\n>> cerere: „${request}”, constrângeri trimise: ${JSON.stringify(constraints)}`);
        const r = await call({ ...body, revise: { idea, constraints, request } });
        const u = r.attempts[0]?.user ?? "";
        const tail = u.indexOf("# The idea the team sees now");
        if (tail >= 0) console.log(`[coada mesajului de revizie]\n${u.slice(tail).split("\n\nYour previous answer")[0]}\n[/coada]`);
        print(`Revizie „${request}”`, r);
        if (!r.ok) break;
        idea = r.answer.pitch; constraints = r.answer.constraints ?? constraints;
      }
    }
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
