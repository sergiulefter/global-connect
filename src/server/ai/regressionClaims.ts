import { isDeepStrictEqual } from "node:util";
import { runEngine } from "../../engine/engine";
import type { ActiveData } from "../../shared/activeData";
import type { HistoryFilter } from "../../shared/condition";
import { fillQueryDefaults } from "../../shared/query";
import type { Measurement } from "./evaluation";
import type { inspectQuestion } from "./regressionArchive";

// These expectations were checked against the catalogue independently of
// the archived model outputs. Score the actual evidence, including zero.
const history = new Map<string, HistoryFilter>([
  ["reguli-teste-86", { types: ["film"], roles: ["lead", "featured", "guest"] }],
  ["reguli-teste-172", { min: 2, max: 2 }],
  ["reguli-teste-174", { from: "2024-01-01" }],
]);
const pauses = new Map([
  ["reguli-fraze-138", "selection"],
  ["reguli-fraze-139", "selection"],
  ["reguli-fraze-144", "selection"],
  ["reguli-fraze-158", "selection"],
  ["reguli-teste-15", "missing_context"],
  ["reguli-teste-16", "missing_context"],
  ["reguli-teste-78", "missing_context"],
  ["reguli-teste-117", "missing_context"],
  ["reguli-teste-120", "missing_context"],
  ["reguli-teste-127", "missing_context"],
  ["reguli-teste-180", "missing_context"],
  ["reguli-teste-202", "missing_context"],
  ["reguli-teste-58", "opponent_fit"],
  ["reguli-teste-59", "opponent_fit"],
  ["reguli-teste-96", "campaign_brief"],
  ["reguli-teste-129", "clarify"],
  ["reguli-teste-130", "clarify"],
  ["reguli-teste-125", "experience_measure"],
  ["reguli-teste-142", "producer_absence"],
  ["reguli-teste-143", "missing_podcast"],
  ["reguli-teste-161", "pair_fit"],
  ["reguli-teste-173", "collaboration_unit"],
  ["reguli-teste-186", "campaign_target"],
  ["reguli-teste-182", "live_performance"],
]);
export const claimChecks = new Set([...history.keys(), ...pauses.keys()]);

export function scoreClaim(row: Awaited<ReturnType<typeof inspectQuestion>>, ms: number, data: ActiveData, date: string): Measurement {
  const { id, parsed, paused, answer } = row;
  const actual = parsed.query;
  const base = { id, ms, actual, paused };
  const expected = pauses.get(id);
  if (expected) {
    const limitation = parsed.warnings.find(w => w.code === "out_of_scope")?.params.reason;
    let pass = paused && !answer && actual.unverified.includes(row.text) && limitation === expected;
    if (expected === "selection" || expected === "missing_context" || expected === "missing_podcast" || expected === "clarify") {
      pass &&= !parsed.nearest.length;
    } else if (expected === "pair_fit" || expected === "opponent_fit") {
      const pair = parsed.nearest[0]?.projectFacts;
      const names = expected === "pair_fit" ? ["tal_connect_r", "tal_delia"] : ["tal_albert_nbn", "tal_speak"];
      pass &&= pair?.kind === "relationship" && isDeepStrictEqual([pair.talentId, pair.withTalentId].sort(), names);
    } else if (expected === "campaign_brief") {
      const missing = parsed.warnings.flatMap(w => w.code === "unknown_name" ? [w.params.name] : []);
      pass &&= !parsed.nearest.length && isDeepStrictEqual(missing, ["Solara Fest", "Sam Nobody"]);
    } else if (expected === "campaign_target") {
      pass &&= actual.budget === 5000 && !parsed.nearest.length &&
        parsed.warnings.some(w => w.code === "unknown_name" && w.params.name === "Brizzo Fizz");
    } else if (expected === "collaboration_unit") {
      const projects = { link: "direct" as const, max: 5 };
      pass &&= isDeepStrictEqual(parsed.nearest, [projects, { ...projects, countBy: "collaborators" as const }]
        .map(history => fillQueryDefaults({ intent: "facts", condition: { history } })));
    }
    return { ...base, kind: "pause", limitation, pass };
  }
  const filter = history.get(id);
  if (!filter) throw Error("Missing claim check " + id);
  const reference = fillQueryDefaults({ intent: "facts", condition: { history: filter } });
  const exactQuery = isDeepStrictEqual(actual, reference);
  const evidence = !!answer?.facts && isDeepStrictEqual(answer.facts, runEngine(reference, data, date).facts);
  return { ...base, kind: "facts", exactQuery, evidence, pass: exactQuery && evidence && !parsed.warnings.length };
}
