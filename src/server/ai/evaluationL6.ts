import { isDeepStrictEqual as equal } from "node:util";
import { runEngine } from "../../engine/engine";
import { projectHistory } from "../../engine/history";
import type { ActiveData } from "../../shared/activeData";
import { answerSchema, interpretAnswerSchema, pitchAnswerSchema, type PitchBody } from "../../shared/api";
import type { Measurement, RequestApp } from "./evaluation";
import { ranking, type L6Case } from "./evaluationL6Cases";
import { pitchFacts } from "./pitchFacts";
import { pitchWords } from "./pitchWords";

type Run = { data: ActiveData; version: number; date: string; live: boolean };

// Check the actual shared-work section. A title in the list of existing formats
// or an individual credit does not establish a performance by both Talents.
function support(body: PitchBody, strict: boolean, { data, date }: Run) {
  const { query, opportunity } = body;
  const history = projectHistory(data.projects, date);
  const w = pitchWords(data, "ro");
  const shared = pitchFacts(body, data, date).split("Direct work together and credited roles:\n")[1]?.split("\n\n")[0] ?? "";
  const pair = [query.anchorId, opportunity.id];
  const credits = data.projectTalents.filter((c) => pair.includes(c.talentId) && history.directCredit(c));
  const direct = data.projects.filter((p) => history.direct(p.id) &&
    pair.every((id) => credits.some((c) => c.talentId === id && c.projectId === p.id)));
  const recordings = direct.filter((p) => p.status === "finished" && ["song", "music_video"].includes(p.type) &&
    pair.every((id) => credits.some((c) => c.talentId === id && c.projectId === p.id &&
      (c.role === "lead" || c.role === "featured"))));
  const projects = strict ? recordings : direct;
  const shown = projects.filter((p) => shared.split("\n").some((line) => line.startsWith(`"${p.title}" (`) &&
    credits.filter((c) => c.projectId === p.id).every((c) => line.includes(`${w.talent(c.talentId).name}: ${w.word("role", c.role)}`))));
  return { id: opportunity.id, recordings: recordings.map((p) => p.id), eligible: projects.map((p) => p.id), shown: shown.map((p) => p.id) };
}

export async function measureL6(item: L6Case, request: RequestApp, run: Run): Promise<Measurement> {
  const start = performance.now();
  const finish = (row: Omit<Measurement, "id" | "kind" | "ms">): Measurement =>
    ({ id: item.id, kind: item.kind, set: item.set, ms: Math.round(performance.now() - start), ...row });

  async function search(query: PitchBody["query"]) {
    const answer = answerSchema.parse(await request("/api/opportunities", { query }));
    if (answer.dataVersion !== run.version) throw Error("Data Version changed");
    return answer;
  }

  const parsed = run.live ? interpretAnswerSchema.parse(await request("/api/ai/interpret", { text: item.text, language: "ro" })) : null;
  const paused = !!parsed && (parsed.query.unverified.length > 0 || parsed.warnings.some((w) => w.code === "out_of_scope"));
  const warnings = parsed?.warnings.map((w) => w.code);
  if (item.kind === "pause") {
    if (!parsed) throw Error("Coverage checks require --live");
    const actual = parsed.query;
    const expected = item.reason === "compilation" ? "pair_history" : "missing_credits";
    const warning = parsed.warnings.find((w) => w.code === "out_of_scope");
    const limitation = warning?.params.reason;
    const pass = actual.unverified.includes(item.text) && limitation === expected;
    const row = { paused, pass, actual, warnings, limitation };
    if (paused) return finish(row);
    // Inspect the misleading search as well. An empty list cannot prove a negative.
    const answer = await search(actual);
    return finish({ ...row, ids: answer.facts?.map((f) => f.talentId) ?? answer.opportunities.map((o) => o.id) });
  }

  const query = parsed?.query ?? item.query;
  const exactQuery = equal(query, item.query);
  const intent = query.intent === item.query.intent;
  const clean = !parsed?.warnings.length && !paused;
  const common = { intent, exactQuery, actual: query, warnings };
  if (paused) return finish({ ...common, pass: false, results: false, error: "unexpected pause" });
  const answer = await search(query);
  const valid = clean && intent && !answer.warnings.length && equal(query, answer.query);

  if (item.kind === "facts") {
    const entries = (answer.facts ?? []).map(({ talentId, credits }) =>
      ({ id: talentId, credits: credits.map((c) => c.projectId).sort() })).sort((a,b) => a.id.localeCompare(b.id));
    const ids = entries.map((e) => e.id);
    const results = equal(ids, item.expected.map((e) => e.id));
    const reference = runEngine(item.query, run.data, run.date).facts;
    const evidence = equal(entries, item.expected) && equal(answer.facts, reference) &&
      !!answer.facts?.every((f) => f.credits.every((c) => c.type === "episode" && c.sources.length > 0));
    return finish({ ...common, results, evidence, ids, entries, pass: valid && exactQuery && evidence });
  }

  const identities = query.anchorType === "talent" && query.anchorId === item.anchorId && query.resultType === "people";
  const expected = ranking(item, run.data, run.date);
  const actual = answer.opportunities.map(({ id, score }) => ({ id, score }));
  const ids = actual.map((o) => o.id);
  const order = equal(ids, expected.map((o) => o.id));
  const results = equal([...ids].sort(), expected.map((o) => o.id).sort());
  const scores = results && actual.every((o) => expected.find((e) => e.id === o.id)?.score === o.score);
  const cards: PitchBody[] = identities && intent ? answer.opportunities.map((opportunity) =>
    ({ opportunity, query, dataVersion: run.version, language: "ro" })) : [];
  const credits = cards.map((body) => support(body, item.kind === "strict", run));
  const evidence = credits.length > 0 && credits.every((c) => c.eligible.length > 0);
  const pitchEvidence = evidence && credits.every((c) => c.shown.length > 0 &&
    (!c.recordings.length || c.recordings.some((id) => c.shown.includes(id))));
  const row = { ...common, identities, results, order, scores, evidence, pitchEvidence, credits, ranking: actual, expectedRanking: expected,
    pass: valid && identities && exactQuery && order && scores && pitchEvidence };
  // Only the actual first card can go to Pitch. Never substitute a reference result.
  if (!run.live || !cards.length || !valid) return finish(row);
  try {
    const { pitch, cached } = pitchAnswerSchema.parse(await request("/api/ai/pitch", cards[0]));
    return finish({ ...row, pitch: pitch.title + " — " + pitch.text, cached });
  } catch (error) {
    if (!(error instanceof Error) || error.message !== "ai_invalid_output") throw error;
    return finish({ ...row, pass: false, error: "pitch: ai_invalid_output" });
  }
}
