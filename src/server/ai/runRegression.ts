import { execFileSync } from "node:child_process";
import { closeSync, existsSync, openSync, writeSync } from "node:fs";
import { resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { buildMeta } from "../../app/api/meta/meta";
import { answerSchema } from "../../shared/api";
import { openDb } from "../db/client";
import { readStore, type StoreContent } from "../db/readStore";
import { seedDifferences } from "../db/seedParity";
import { today } from "../today";
import { measure, summarize, type Measurement } from "./evaluation";
import { evaluationCases } from "./evaluationCases";
import { briefs } from "./evaluationBriefs";
import { measureBrief, selectBriefs } from "./measureBrief";
import { measureL6 } from "./evaluationL6";
import { l6Cases, l6Dataset } from "./evaluationL6Cases";
import { filterChecks, scoreFilter } from "./regressionFilters";
import { claimChecks, scoreClaim } from "./regressionClaims";
import { episodeChecks, scoreEpisode } from "./regressionEpisodes";
import { archive, inspectQuestion } from "./regressionArchive";
import { checkProbe, conversation, probes, revisionChain } from "./regressionFlows";
import { regressionQueue } from "./regressionQueue";
import { localRegression } from "./regressionLocal";

const { values } = parseArgs({ options: { live: { type: "boolean" }, report: { type: "string" } } });
const live = !!values.live;
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();

function revision() {
  if (git("status", "--porcelain")) throw Error("Commit the evaluation revision before running");
  return git("rev-parse", "HEAD");
}

async function run(store: StoreContent, write: (row: unknown) => void, verify: () => Promise<void>) {
  const meta = buildMeta(store);
  const data = l6Dataset(meta);
  if (seedDifferences(data, store.data).length) throw Error("Active Data differs from the seed");
  const version = store.dataVersion, date = today();
  const context = { data, date, version, live };
  const local = localRegression(store, date, live);
  const handoff = archive();
  const start = { revision: revision(), date, version, mode: live ? "uncached local" : "structured",
    archive: { revision: handoff.revision, inputs: handoff.items.length, distinct: handoff.distinct, duplicates: handoff.duplicates } };
  write(start);
  console.log(start);
  let rows: Measurement[] = [];
  let failed = 0, review = 0, count = 0;
  const { check, inspect, flush } = regressionQueue(live, (path, body) => {
    if (today() !== date) throw Error("Date changed");
    return local(path, body);
  }, entry => {
    write(entry);
    count++;
    if ("row" in entry) {
      rows.push(entry.row);
      if (!entry.row.pass) failed++;
    } else {
      if (live) review++;
      if ("error" in entry) failed++;
    }
  }, async () => {
    await verify();
    console.log({ count, failed, review });
  });
  async function section(name: string) {
    await flush();
    await verify();
    if (start.revision !== revision() || today() !== date) throw Error("Revision or date changed");
    const report = { name, ...summarize(rows) };
    console.log(JSON.stringify(report));
    write(report);
    rows = [];
  }
  for (const suite of ["catalogue", "scenarios"] as const) {
    for (const variant of ["ro", "plain", "en"] as const) {
      for (const item of evaluationCases(meta, variant, suite)) {
        if (!live && ["pause", "revision"].includes(item.kind)) continue;
        check(item.id, request => measure(item, request, version, live, { data, date }), item.kind === "revision");
      }
      await section(suite + "-" + variant);
    }
  }
  for (const item of l6Cases) {
    if (live || item.kind !== "pause") check(item.id, request => measureL6(item, request, context), true);
  }
  await section("l6");
  // Keep the new control families out of the tuning run.
  for (const b of briefs.filter(selectBriefs("diagnostic", undefined, live))) {
    check(b.id, request => measureBrief(b, request, context), b.topic === "creative");
  }
  await section("diagnostic-briefs");
  if (live) {
    for (const [i, texts] of probes.entries()) {
      const id = "probe-" + (i + 1);
      check(id, async (request, trace) => {
        const begin = performance.now();
        const flow = await conversation(texts, meta, request);
        trace.push(flow.transcript);
        return { id, kind: "probe", pass: checkProbe(i, flow), ms: Math.round(performance.now() - begin) };
      });
    }
    for (const lang of ["ro", "en"] as const) {
      const id = "chain-" + lang;
      check(id, async (request, trace) => {
        const begin = performance.now();
        const result = await revisionChain(lang, request, version);
        trace.push(result);
        return { id, kind: "revision", pass: result.pass, revisionCheck: result.pass, ms: Math.round(performance.now() - begin) };
      }, true);
    }
    await section("probes-and-revisions");
  }

  // Historical predictions can be wrong. Keep them out of the pass rate.
  if (live) for (const [i, texts] of handoff.demos.entries()) {
    inspect("demo-" + (i + 1), async request => (await conversation(texts, meta, request)).transcript);
  }
  for (const item of handoff.items) {
    const score = episodeChecks.has(item.id) ? scoreEpisode : claimChecks.has(item.id) ? scoreClaim
      : filterChecks.has(item.id) ? scoreFilter : undefined;
    if (live && score) {
      check(item.id, async (request, trace) => {
        const begin = performance.now();
        const comparison = await inspectQuestion(item, request, version);
        trace.push({ comparison });
        const ms = Math.round(performance.now() - begin);
        return score(comparison, ms, data, date);
      });
      continue;
    }
    inspect(item.id, async request => {
      if (live) return inspectQuestion(item, request, version);
      if (item.reference.unverified.length) return { historicalPause: true };
      const answer = answerSchema.parse(await request("/api/opportunities", { query: item.reference }));
      return { replayed: true, opportunities: answer.opportunities.length, facts: answer.facts?.length,
        credits: answer.projectFacts?.credits.length };
    });
  }
  if (live) await section("reviewed-archive");
  else await flush();
  await verify();
  if (start.revision !== revision() || today() !== date) throw Error("Revision or date changed");
  const end = { complete: true, count, failed, review, archive: handoff.items.length };
  write(end);
  console.log(end);
  if (failed) process.exitCode = 1;
}

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  if (!values.report || resolve(values.report).startsWith(process.cwd() + sep)) throw Error("Use a new private report path outside the repo");
  const { db, close } = openDb();
  try {
    const store = await readStore(db);
    const file = openSync(values.report, "wx", 0o600);
    try {
      await run(store, row => writeSync(file, JSON.stringify(row) + "\n"), async () => {
        if ((await readStore(db)).dataVersion !== store.dataVersion) throw Error("Data Version changed");
      });
    } finally { closeSync(file); }
  } finally { await close(); }
}

main().catch((e: unknown) => {
  console.error("Incomplete regression", e instanceof Error ? e.message : "Unexpected error");
  process.exitCode = 1;
});
