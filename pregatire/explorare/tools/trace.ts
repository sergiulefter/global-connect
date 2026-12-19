// Urmărește drumul unei întrebări: regula client (followUp) -> regulă server sau model
// -> Query -> verificări de după model -> Engine. Read-only: nu scrie nimic în Store.
//
// Rulare (din rădăcina repo-ului):
//   npx tsx pregatire/explorare/tools/trace.ts "întrebarea 1" "continuare 2" ...
//   npx tsx pregatire/explorare/tools/trace.ts --file pregatire/explorare/tools/cazuri.json
//   opțiuni: --no-model (doar regulile, fără apel la model), --data seed (implicit neon),
//            --prepare (încălzește promptul Interpret pe Mac și iese), --full (Query complet)
// Fiecare argument liber e o tură din ACEEAȘI conversație: tura N primește ca `current`
// Query-ul rezultat la tura N-1, exact cum face pagina Ask (src/app/app/page.tsx).
// Fișierul JSON: [["q1","q2"],["altă conversație"]].
import { readFileSync } from "node:fs";
import { loadDataset } from "../../../src/server/db/seedFiles";
import { interpret, currentSearchFields } from "../../../src/server/ai/interpret";
import { interpretSystemMessage } from "../../../src/server/ai/interpretPrompt";
import { createModelClient } from "../../../src/server/ai/modelClient";
import { pairQuestion } from "../../../src/server/ai/interpretPairs";
import { projectFactQuestion } from "../../../src/server/ai/interpretProjectFacts";
import { checkScope, namedPlacement, outsideScope } from "../../../src/server/ai/interpretScope";
import { episodeQuestion } from "../../../src/server/ai/interpretEpisodes";
import { sameEpisodeLimit, unsupportedRequest } from "../../../src/server/ai/interpretSafeguards";
import { excludeFromSearch } from "../../../src/server/ai/interpretExclusions";
import { talentMentions } from "../../../src/server/ai/interpretNames";
import { splitPreference } from "../../../src/server/ai/interpretPreference";
import { newExperienceQuestion } from "../../../src/server/ai/interpretConditions";
import { missingNibiruCampaign, standaloneCampaign } from "../../../src/server/ai/interpretEvidence";
import { answerQuery } from "../../../src/app/api/opportunities/answer";
import { followUp } from "../../../src/components/followUp";
import { today } from "../../../src/server/today";
import type { ActiveData } from "../../../src/shared/activeData";
import type { Answer, Meta } from "../../../src/shared/api";
import type { Query } from "../../../src/shared/query";

const args = process.argv.slice(2);
const flag = (f: string) => args.includes(f);
const opt = (f: string) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };
const free = args.filter((a, i) => !a.startsWith("--") && !["--file", "--data"].includes(args[i - 1]));

const envFile = (file: string) => Object.fromEntries(readFileSync(file, "utf8").split(/\r?\n/)
  .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));

async function loadData(): Promise<{ data: ActiveData; dataVersion: number }> {
  if (opt("--data") === "seed") return { data: loadDataset("data/seed"), dataVersion: -1 };
  process.env.DATABASE_URL = envFile(".env.cloud.local").DATABASE_URL;
  const { openDb } = await import("../../../src/server/db/client");
  const { readStore } = await import("../../../src/server/db/readStore");
  const { db, close } = openDb();
  try { return await readStore(db); } finally { await close(); }
}

const raw: { ms: number; text: string; status: number }[] = [];
const env = { ...process.env, ...envFile(".env.local"), MODEL_PROVIDER: "local", LOCAL_MODEL_MANAGER: "true" };
const client = createModelClient({
  env, log: () => {},
  fetch: async (input, init) => {
    const t = performance.now();
    const res = await fetch(input, init);
    if (String(input).endsWith("/chat/completions")) {
      const text = await res.clone().text().catch(() => "");
      let content = text;
      try { content = JSON.parse(text).choices[0].message.content; } catch { /* keep */ }
      raw.push({ ms: Math.round(performance.now() - t), text: content, status: res.status });
    }
    return res;
  },
});

// Aceeași ordine ca interpretCasting() din src/server/ai/interpret.ts. Dacă acolo se schimbă, schimbă și aici.
function preModelRoute(question: string, data: ActiveData, current: Query | undefined, date: string): string | null {
  const split = splitPreference(question);
  if (!split.question && split.preference) return "splitPreference(doar preferință)";
  const q = split.question;
  if (talentMentions(q, data).ambiguous) return "talentMentions.ambiguous -> refusal(clarify)";
  let cur = current;
  if (cur && newExperienceQuestion(q, cur)) cur = undefined;
  if (cur && excludeFromSearch(q, data, cur)) return "excludeFromSearch";
  if (pairQuestion(q, data, cur)) return "pairQuestion";
  if (projectFactQuestion(q, data, cur?.projectFacts)) return "projectFactQuestion";
  if (outsideScope(q)) return "outsideScope";
  if (namedPlacement(q, data)) return "namedPlacement";
  if (episodeQuestion(q, data)) return "episodeQuestion";
  if (unsupportedRequest(q, data)) return "unsupportedRequest";
  if (!cur && missingNibiruCampaign(q, data, date) && standaloneCampaign(q)) return "missingNibiruCampaign+standalone";
  return null;
}

const nameOf = (data: ActiveData) => (id: string) => data.talents.find((t) => t.id === id)?.name ?? id;
const titleOf = (data: ActiveData) => (id: string) => data.projects.find((p) => p.id === id)?.title ?? id;

function summarize(answer: Answer, data: ActiveData) {
  const name = nameOf(data), title = titleOf(data);
  return {
    intent: answer.query.intent, resultType: answer.query.resultType, anchor: answer.anchor?.name ?? null,
    warnings: answer.warnings, hidden: answer.hidden,
    facts: answer.facts && { count: answer.facts.length, first: answer.facts.slice(0, 8).map((f) => `${name(f.talentId)} (${f.credits.length} credite)`) },
    projectFacts: answer.projectFacts && { credits: answer.projectFacts.credits.length },
    opportunities: answer.opportunities.slice(0, 6).map((o) => ({
      members: o.members.map((m) => `${m.name}${m.isExternal ? " (ext)" : ""}`).join(" + "),
      score: o.score,
      project: o.project?.title,
      reasons: o.reasons.filter((r) => r.points > 0).map((r) => `${r.component}:${r.points}/${r.maxPoints}`).join(" "),
      risks: o.risks.map((r) => r.code).join(","),
      unknowns: o.unknowns.map((u) => u.code ?? u).join(","),
      path: o.connectionPaths.slice(0, 1).map((p) => JSON.stringify(p).slice(0, 160)),
    })),
    total: answer.opportunities.length,
    tiesAtTop: answer.opportunities.filter((o) => o.score === answer.opportunities[0]?.score).length,
    _title: title,
  };
}

async function main() {
  const { data, dataVersion } = await loadData();
  const date = today();
  const system = interpretSystemMessage(data, date);
  console.log(JSON.stringify({ source: opt("--data") ?? "neon", dataVersion, date, talents: data.talents.length }));
  if (flag("--prepare")) {
    for (let i = 0; i < 100; i++) {
      const state = await client.prepareModel("interpret", system);
      console.log("prepare interpret:", state);
      if (state === "ready") return;
      await new Promise((r) => setTimeout(r, 2500));
    }
    return;
  }
  const conversations: string[][] = opt("--file") ? JSON.parse(readFileSync(opt("--file")!, "utf8")) : [free];
  const meta = { skills: data.skills } as unknown as Meta;
  for (const turns of conversations) {
    let current: Query | undefined;
    let shown: Answer | undefined;
    console.log("\n======== conversație ========");
    for (const question of turns) {
      raw.length = 0;
      const out: Record<string, unknown> = { question, current: current ? currentSearchFields(current) : null };
      if (shown) {
        const f = followUp(question, shown, null, meta);
        if (f) { out.clientFollowUp = f.kind; console.log(JSON.stringify(out, null, 1)); continue; }
      }
      out.preModelRoute = preModelRoute(question, data, current, date);
      if (!out.preModelRoute && flag("--no-model")) { out.note = "ar merge la model"; console.log(JSON.stringify(out, null, 1)); continue; }
      const t = performance.now();
      let model: unknown;
      try {
        const answer = await interpret(question, data, date, async (req) => {
          const r = await client.callModel(req as never);
          model = r;
          return r as never;
        }, system, current);
        out.ms = Math.round(performance.now() - t);
        out.modelCalls = raw.map((r) => ({ ms: r.ms, status: r.status, output: r.text.slice(0, 1500) }));
        out.warnings = answer.warnings;
        if (answer.notApplied?.length) out.notApplied = answer.notApplied;
        const refused = answer.warnings.some((w) => w.code === "out_of_scope");
        if (model && refused) {
          const m = model as { outOfScope?: boolean; reason?: string; query: Query; refinement?: boolean };
          out.refusedBy = m.outOfScope ? `model outOfScope${m.reason ? ` (${m.reason})` : ""} / schema transform` :
            sameEpisodeLimit(question, m.query, data) ? "sameEpisodeLimit" :
            checkScope(question, m.query, data, m.refinement ? current : undefined) ? "checkScope" : "after-model (ideas+unknownNames or other)";
        }
        if (!model && raw.length > 1) out.refusedBy = "două răspunsuri greșite sau retry care schimbă cererea -> clarify";
        out.query = flag("--full") ? answer.query : currentSearchFields(answer.query);
        if (!refused && !answer.warnings.some((w) => w.code === "unknown_start" && !answer.query.unverified.length)) {
          const res = answerQuery(answer.query, { data, dataVersion }, date);
          if (res.ok) { shown = res.value; const s = summarize(res.value, data); delete (s as Record<string, unknown>)._title; out.engine = s; }
          else out.engineError = res.message;
          current = answer.query;
        }
      } catch (e) {
        out.ms = Math.round(performance.now() - t);
        out.error = e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 800) : String(e);
        out.modelCalls = raw.map((r) => ({ ms: r.ms, status: r.status, output: r.text.slice(0, 1500) }));
      }
      console.log(JSON.stringify(out, null, 1));
    }
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
