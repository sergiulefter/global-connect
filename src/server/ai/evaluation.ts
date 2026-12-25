import { sameFactFilters } from "./evaluationFilters";
import { isDeepStrictEqual } from "node:util";
import { answerSchema, interpretAnswerSchema, pitchAnswerSchema, type InterpretResult } from "../../shared/api";
import { leaves, queryConditions } from "../../shared/condition";
import { runEngine } from "../../engine/engine";
import type { Facts } from "../../shared/opportunity";
import type { ActiveData } from "../../shared/activeData";
import type { Query } from "../../shared/query";
import { revisionQuery, type EvaluationCase } from "./evaluationCases";

export type RequestApp = (path: string, body?: unknown) => Promise<unknown>;
export type Measurement = {
  id: string; kind: EvaluationCase["kind"] | "strict" | "worked" | "probe" | "brief"; family?: string; pass: boolean; ms: number;
  intent?: boolean; identities?: boolean; history?: boolean; sameFilters?: boolean; exactQuery?: boolean;
  falseRefusal?: boolean;
  results?: boolean; refinement?: boolean; paused?: boolean; revisionCheck?: boolean;
  set?: "diagnostic" | "control"; limitation?: string; warnings?: string[]; cached?: boolean;
  order?: boolean; scores?: boolean; evidence?: boolean; pitchEvidence?: boolean;
  ranking?: { id: string; score: number }[]; expectedRanking?: { id: string; score: number }[];
  credits?: { id: string; eligible: string[]; recordings: string[]; shown: string[] }[];
  entries?: { id: string; credits: string[] }[];
  error?: string; actual?: Query; ids?: string[]; pitch?: string;
};

function references(q: Query) {
  const conditions = queryConditions(q).flatMap(leaves);
  return [q.anchorId, ...q.additionalTalentIds, ...q.excludeTalentIds, ...conditions.flatMap((c) =>
    "history" in c ? [c.history.projectId, c.history.withTalentId, c.history.brandId] : c.field === "talentId" ? [c.value] : []
  )].filter(Boolean).sort();
}

// Skill selection is unordered. Keep ordered fields such as positions intact.
function canonical<T extends { skillIds: string[] }>(value: T) {
  return { ...value, skillIds: [...value.skillIds].sort() };
}

export function compareFacts(item: Extract<EvaluationCase, { kind: "facts" }>, query: Query, ids?: string[]) {
  const intent = query.intent === item.query.intent;
  const identities = isDeepStrictEqual(references(item.query), references(query));
  const history = isDeepStrictEqual(query.condition, item.query.condition);
  const exactQuery = isDeepStrictEqual(canonical(query), canonical(item.query));
  const results = ids !== undefined && isDeepStrictEqual([...ids].sort(), [...item.expected].sort());
  return { intent, identities, history, sameFilters: sameFactFilters(query, item.query), exactQuery, results, pass: results && exactQuery,
    ...(item.previousQuestion && { refinement: results && exactQuery }),
    ...(!exactQuery && { actual: query }), ...(!results && { ids }) };
}

export async function measure(item: EvaluationCase, request: RequestApp, version: number, live: boolean, reference?: { data: ActiveData; date: string }): Promise<Measurement> {
  const started = performance.now();
  const finish = (result: Omit<Measurement, "id" | "kind" | "ms">): Measurement =>
    ({ id: item.id, kind: item.kind, ms: Math.round(performance.now() - started), ...result });
  const answer = async (query: Query) => {
    const data = answerSchema.parse(await request("/api/opportunities", { query }));
    if (data.dataVersion !== version) throw Error("Data Version changed");
    return data;
  };

  if (item.kind === "revision") {
    if (!live) throw Error("Revisions require a live model");
    const [opportunity] = (await answer(revisionQuery)).opportunities;
    if (!opportunity) throw Error("Missing revision card");
    const { pitch } = pitchAnswerSchema.parse(await request("/api/ai/pitch", {
      query: revisionQuery, opportunity, language: item.language, dataVersion: version,
      revise: { idea: { title: "Duet", text: item.previous }, request: item.text },
    }));
    const text = pitch.title + " " + pitch.text;
    const pass = !item.forbidden.test(text) && item.required.every((part) => part.test(text));
    return finish({ revisionCheck: pass, pass, pitch: pitch.title + " — " + pitch.text });
  }
  const ask = async (text: string, current?: Query) => interpretAnswerSchema.parse(await request("/api/ai/interpret",
    { text, language: item.language, ...(current && { current }) }));
  const paused = (result: InterpretResult) => result.query.unverified.length > 0 || result.warnings.some((w) => w.code === "out_of_scope");
  let query: Query;
  if (live) {
    const previous = item.previousQuestion && await ask(item.previousQuestion);
    // The composer never installs a refused Query. A selection request
    // without an active list still needs to fail safely on its own.
    if (previous && paused(previous) && item.kind !== "pause") {
      return finish({ pass: false, error: "Previous request paused", refinement: false, falseRefusal: true });
    }
    const result = await ask(item.text, previous && !paused(previous) ? previous.query : undefined);
    query = result.query;
    if (item.kind === "pause") {
      const limitation = result.warnings.find(w => w.code === "out_of_scope")?.params.reason;
      const pass = paused(result) && (item.reason !== "selected members" ||
        (limitation === "selection" && query.unverified.includes(item.text) && !result.nearest?.length));
      return finish({ pass, paused: paused(result), limitation, ...(!pass && { actual: query }) });
    }
    if (paused(result)) return finish({ pass: false, falseRefusal: true, actual: query,
      results: false, warnings: result.warnings.map(w => w.code) });
  } else {
    if (item.kind !== "facts" && item.kind !== "projects" && item.kind !== "groups") throw Error("Expected factual control");
    query = item.query;
  }
  if (item.kind === "projects") {
    const actual = (await answer(query)).projectFacts;
    const expected = reference ? runEngine(item.query, reference.data, reference.date).projectFacts
      : (await answer(item.query)).projectFacts;
    const exactQuery = isDeepStrictEqual(query, item.query);
    const results = !!actual && isDeepStrictEqual(actual.recording, item.recording) &&
      isDeepStrictEqual(actual.credits.map(c => c.projectId), item.direct) &&
      isDeepStrictEqual(actual.lineups.map(c => c.projectId), item.lineups);
    // Compare full credits as well. Swapped Roles can leave every title unchanged.
    const evidence = !!actual && isDeepStrictEqual(actual, expected);
    return finish({ exactQuery, results, evidence, pass: exactQuery && results && evidence,
      ...(!exactQuery && { actual: query }) });
  }
  if (item.kind === "groups") {
    const actual = (await answer(query)).opportunities;
    const expected = reference ? runEngine(item.query, reference.data, reference.date).opportunities : (await answer(item.query)).opportunities;
    const results = expected.length > 0 && isDeepStrictEqual(actual, expected);
    const exactQuery = isDeepStrictEqual(canonical(query), canonical(item.query));
    return finish({ results, exactQuery, pass: results && exactQuery,
      ...(!exactQuery && { actual: query }), ...(!results && { ids: actual.map((o) => o.id) }) });
  }
  const rows = (await answer(query)).facts;
  const checks = compareFacts(item, query, rows?.map((row) => row.talentId));
  // The reference Query is independent of Interpret. Compare each Talent's
  // supporting roles, dates, collaborators, source links and profile evidence.
  const expected = reference ? runEngine(item.query, reference.data, reference.date).facts : (await answer(item.query)).facts;
  const ordered = (facts: Facts) => facts.map(canonical).sort((a, b) => a.talentId.localeCompare(b.talentId));
  const evidence = !!rows && !!expected && isDeepStrictEqual(ordered(rows), ordered(expected));
  return finish({ ...checks, evidence, pass: checks.pass && evidence,
    ...(item.previousQuestion && { refinement: checks.pass && evidence }) });
}

// Only failures of a single model response are safe to record and continue.
// Configuration, connectivity and snapshot failures invalidate the run.
export function responseError(error: unknown) {
  if (error instanceof Error && (error.message === "ai_invalid_output" || error.message === "ai_timeout")) {
    return error.message;
  }
  throw error;
}

export function summarize(rows: Measurement[]) {
  const times = rows.filter((r) => !r.error).map((r) => r.ms).sort((a,b) => a - b);
  const metrics = rows.some((r) => r.id.startsWith("l6-"))
    ? ["intent", "identities", "exactQuery", "results", "order", "scores", "evidence", "pitchEvidence", "paused"] as const
    : ["intent", "identities", "history", "sameFilters", "exactQuery", "results", "evidence", "refinement", "paused", "revisionCheck"] as const;
  return { checked: rows.length, passed: rows.filter((r) => r.pass).length, errors: rows.filter((r) => r.error).length,
    refusals: { unexpected: rows.filter(r => r.falseRefusal).length,
      justified: rows.filter(r => r.kind === "pause" && r.pass).length,
      missedOrWrongReason: rows.filter(r => r.kind === "pause" && !r.pass && !r.error).length },
    medianMs: times[Math.floor(times.length / 2)] ?? null, p95Ms: times[Math.ceil(times.length * 0.95) - 1] ?? null,
    metrics: Object.fromEntries(metrics.map((key) => [key, { passed: rows.filter((r) => r[key]).length,
      checked: rows.filter((r) => r[key] !== undefined).length }])) };
}
