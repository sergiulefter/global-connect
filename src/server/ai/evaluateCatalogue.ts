import { writeFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { parseArgs } from "node:util";
import { z } from "zod";
import { metaSchema, type Meta } from "../../shared/api";
import { modelProviderAnswerSchema } from "../../shared/aiStatus";
import { today } from "../today";
import { measure, responseError, summarize, type Measurement, type RequestApp } from "./evaluation";
import { measureL6 } from "./evaluationL6";
import { l6Cases, l6Dataset } from "./evaluationL6Cases";
import { briefs } from "./evaluationBriefs";
import { measureBrief, selectBriefs } from "./measureBrief";
import { evaluationCases } from "./evaluationCases";

// No Extract endpoint here. It would create pending Proposals.
const origin = new URL(process.env.APP_ORIGIN || "http://localhost:3000");
const { values } = parseArgs({ options: {
  live: { type: "boolean" }, suite: { type: "string" }, variant: { type: "string" },
  set: { type: "string" }, provider: { type: "string" }, report: { type: "string" }, cases: { type: "string" },
} });
const suite = z.enum(["catalogue", "scenarios", "l6", "briefs", "all"]).parse(values.suite ?? "catalogue");
const variant = z.enum(["ro", "plain", "en", "all"]).parse(values.variant ?? "ro");
const provider = z.enum(["local", "hosted", "both"]).parse(values.provider ?? "local");
const subset = z.enum(["diagnostic", "control"]).optional().parse(values.set);
const live = !!values.live;
const selected = values.cases?.split(",").map((n) => z.coerce.number().int().positive().parse(n));

async function connect(target: "local" | "hosted") {
  let cookie = "";
  const request: RequestApp = async (path, body) => {
    const response = await fetch(new URL(path, origin), {
      method: body === undefined ? "GET" : "POST", redirect: "error", signal: AbortSignal.timeout(300000),
      headers: { "content-type": "application/json", ...(cookie && { cookie }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const result = await response.json();
    if (!response.ok) throw Error(result.error?.code ?? String(response.status));
    if (path === "/api/ai/provider" && body) cookie = response.headers.get("set-cookie")?.split(";")[0] ?? "";
    return result;
  };
  if (!live) return request;
  if (target === "hosted") {
    const password = process.env.EVAL_HOSTED_PASSWORD;
    if (!password || (origin.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname))) {
      throw Error("Hosted evaluation requires EVAL_HOSTED_PASSWORD and an HTTPS or loopback origin");
    }
    await request("/api/ai/provider", { provider: target, password });
  }
  if (modelProviderAnswerSchema.parse(await request("/api/ai/provider")).provider !== target) throw Error("Provider mismatch");
  if (target === "local") {
    const deadline = Date.now() + 300000;
    while (true) {
      const { state } = z.object({ state: z.enum(["ready", "preparing"]) }).parse(await request("/api/ai/prepare", { page: "/app" }));
      if (state === "ready") break;
      if (Date.now() > deadline) throw Error("Local readiness timeout");
      await wait(2500);
    }
  }
  return request;
}

function selectCases(meta: Meta) {
  const include = (i: number) => !selected || selected.includes(i + 1);
  if (suite === "briefs") return briefs.filter(selectBriefs(subset, selected, live));
  if (suite === "l6") {
    return l6Cases.filter((item, i) => include(i) && (!subset || subset === item.set) && (live || item.kind !== "pause"));
  }
  const sets = suite === "all" ? ["catalogue", "scenarios"] as const : [suite];
  const variants = variant === "all" ? ["ro", "plain", "en"] as const : [variant];
  return sets.flatMap((set) => variants.flatMap((v) =>
    evaluationCases(meta, v, set, selected)));
}

async function evaluate() {
  if (suite === "l6" && (variant !== "ro" || provider !== "local")) throw Error("L6 uses the original Romanian questions and local provider");
  if (suite === "briefs" && (variant !== "ro" || provider !== "local")) throw Error("Briefs use original languages and local models");
  if (subset && suite !== "l6" && suite !== "briefs") throw Error("--set requires l6 or briefs");
  if (!live && (suite === "scenarios" || suite === "all" || provider !== "local")) throw Error("Scenarios and provider selection require --live");
  const reports = [];
  let version: number | undefined;
  const date = today();
  for (const target of provider === "both" ? ["local", "hosted"] as const : [provider]) {
    const request = await connect(target);
    const meta = metaSchema.parse(await request("/api/meta"));
    version ??= meta.dataVersion;
    if (version !== meta.dataVersion) throw Error("Data Version changed");
    const data = l6Dataset(meta);
    const items = selectCases(meta);
    if (!items.length) throw Error("No cases selected");
    const rows: Measurement[] = [];
    for (const item of items) {
      if (today() !== date) throw Error("Date changed, prepare the new prompts before restarting");
      const started = performance.now();
      try {
        if ("family" in item) {
          rows.push(await measureBrief(item, request, { data, date, version, live }));
        } else if ("set" in item) {
          rows.push(await measureL6(item, request, { data, date, version, live }));
        } else {
          rows.push(await measure(item, request, version, live, { data, date }));
        }
      } catch (error) {
        rows.push({ id: item.id, kind: item.kind, ...("set" in item && { set: item.set }),
          pass: false, ms: Math.round(performance.now() - started), error: responseError(error) });
      }
      const result = rows.at(-1)!;
      if (!result.pass) {
        const { id, error, exactQuery, results, order, scores, evidence, pitchEvidence, paused } = result;
        console.log(JSON.stringify(result.set ? { id, error, exactQuery, results, order, scores, evidence, pitchEvidence, paused } : result));
      }
    }
    if (metaSchema.parse(await request("/api/meta")).dataVersion !== version) throw Error("Data Version changed");
    if (today() !== date) throw Error("Date changed during evaluation");
    const summary = summarize(rows);
    const sets = suite === "l6" ? ["diagnostic", "control"].flatMap((set) => {
      const group = rows.filter((row) => row.set === set);
      return group.length ? [{ set, ...summarize(group) }] : [];
    }) : undefined;
    sets?.forEach((group) => console.log(JSON.stringify(group)));
    const label = live ? target : "structured";
    console.log(JSON.stringify({ provider: label, version, date, ...summary }));
    reports.push({ provider: label, version, date, summary, sets, rows });
    if (summary.passed !== rows.length) process.exitCode = 1;
  }
  if (values.report) writeFileSync(values.report, JSON.stringify(reports, null, 2) + "\n", { mode: 0o600 });
}

evaluate().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Evaluation failed");
  process.exitCode = 1;
});
