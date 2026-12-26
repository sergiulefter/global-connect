import { isDeepStrictEqual as equal } from "node:util";
import { answerQuery } from "../../app/api/opportunities/answer";
import type { ActiveData } from "../../shared/activeData";
import { answerSchema, interpretAnswerSchema, pitchAnswerSchema } from "../../shared/api";
import type { Query } from "../../shared/query";
import type { Brief } from "./evaluationBriefs";
import { responseError, type Measurement, type RequestApp } from "./evaluation";
import { sameFactFilters } from "./evaluationFilters";
import { fixedCastProblems, ideaProblems, claimProblems } from "./pitchChecks";
import { constraintProblems } from "./pitchConstraints";

export function selectBriefs(set = "diagnostic", selected?: number[], live = false) {
  return (b: Brief) => b.set === set && (!selected || selected.includes(b.number)) && (live || b.kind !== "pause");
}

export async function measureBrief(item: Brief, request: RequestApp,
  run: { data: ActiveData; version: number; date: string; live: boolean }): Promise<Measurement> {
  const started = performance.now();
  const finish = (row: Omit<Measurement, "id" | "kind" | "ms">): Measurement => ({
    ...row, id: item.id, kind: item.kind, family: item.family, set: item.set, ms: Math.round(performance.now() - started),
  });
  const ask = async (text: string, current?: Query) => interpretAnswerSchema.parse(await request("/api/ai/interpret",
    { text, language: item.language, ...(current && { current }) }));
  const paused = (a: Awaited<ReturnType<typeof ask>>) =>
    a.query.unverified.length > 0 || a.warnings.some(w => w.code === "out_of_scope");
  const prior = run.live && item.previousQuestion ? await ask(item.previousQuestion) : undefined;
  if (prior && paused(prior)) return finish({ pass: false, falseRefusal: true, refinement: false, actual: prior.query });
  const parsed = run.live ? await ask(item.text, prior?.query) : undefined;
  const warnings = parsed?.warnings.map(w => w.code);
  if (item.kind === "pause") {
    if (!parsed) throw Error("Refusals require live Interpret");
    const limitation = parsed.warnings.find(w => w.code === "out_of_scope")?.params.reason;
    return finish({ pass: limitation === item.reason && parsed.query.unverified.includes(item.text),
      paused: paused(parsed), limitation, warnings, actual: parsed.query });
  }
  if (parsed && paused(parsed)) return finish({ pass: false, falseRefusal: true, actual: parsed.query, warnings });
  const query = parsed?.query ?? item.query;
  const response = answerSchema.parse(await request("/api/opportunities", { query }));
  if (response.dataVersion !== run.version) throw Error("Data Version changed");
  // Reference comes from the independently authored Query, never the model.
  const ref = answerQuery(item.query, { data: run.data, dataVersion: run.version }, run.date);
  if (!ref.ok) throw Error(ref.message);
  const expected = answerSchema.parse(ref.value);
  const ids = (answer: typeof expected) => {
    const p = answer.projectFacts;
    if (p) return [...p.credits, ...p.lineups, ...p.archive, ...(p.via?.credits ?? [])].map(c => c.projectId);
    return answer.facts?.map(f => f.talentId) ?? answer.opportunities.map(o => o.id);
  };
  const results = equal(ids(response), ids(expected));
  // An OR can return both requested Skills in either order. Align with
  // catalogue evidence checks, retaining every credit and result position.
  const comparable = (answer: typeof expected) => ({
    ...answer, query: item.query,
    facts: answer.facts?.map(f => ({ ...f, skillIds: [...f.skillIds].sort() })),
  });
  const evidence = equal(comparable(response), comparable(expected));
  const exactQuery = equal(query, item.query) && equal(response.query, query);
  const pass = exactQuery && evidence && !warnings?.length && !parsed?.notApplied.length &&
    !prior?.warnings.length && !prior?.notApplied.length;
  const row = { results, evidence, exactQuery, pass, warnings, ids: ids(response), actual: query,
    ...(prior && { refinement: pass }), ...(item.query.intent === "facts" && { sameFilters: sameFactFilters(query, item.query) }) };
  if (!run.live || item.topic !== "creative" || !pass) return finish(row);
  const [opportunity] = response.opportunities;
  if (!opportunity) return finish({ ...row, pass: false, error: "No creative result" });
  try {
    const { pitch, cached } = pitchAnswerSchema.parse(await request("/api/ai/pitch",
      { query, opportunity, language: item.language, dataVersion: run.version }));
    const problems = [...fixedCastProblems(pitch, opportunity.members), ...claimProblems(pitch),
      ...ideaProblems(pitch, query.projectType ?? undefined), ...constraintProblems(pitch, query.ideaConstraints ?? [])];
    return finish({ ...row, pitch: pitch.title + " — " + pitch.text, cached, pass: !problems.length,
      pitchEvidence: !problems.length, warnings: problems });
  } catch (error) {
    return finish({ ...row, pass: false, error: responseError(error) });
  }
}
