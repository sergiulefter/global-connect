import { isDeepStrictEqual } from "node:util";
import type { Role } from "../../shared/enums";
import type { Measurement } from "./evaluation";
import type { inspectQuestion } from "./regressionArchive";

// Reviewed episode credits, independent of the historical model predictions.
// A named host must be part of the evidence on that very episode.
type Credit = { talentId: string; projectId: string; role: Role; host?: string };
const guests = (projectId: string, ...ids: string[]): Credit[] =>
  ids.map(talentId => ({ projectId, talentId, role: "guest" }));
const common = [
  { ...guests("prj_fs_143", "tal_irina_rimes")[0], host: "tal_mihai_morar" },
  { ...guests("prj_am_12", "tal_irina_rimes")[0], host: "tal_catalin_maruta" },
];
const fs292 = guests("prj_fs_292", "tal_smiley", "tal_alex_velea", "tal_connect_r");
const morar: Credit = { talentId: "tal_mihai_morar", projectId: "prj_fs_292", role: "host" };

export const episodeChecks = new Map<string, Credit[] | "pause">([
  ["reguli-fraze-1", common],
  ["reguli-fraze-6", guests("prj_fs_299", "tal_deliric")],
  ["reguli-fraze-12", guests("prj_am_12", "tal_irina_rimes")],
  ["reguli-fraze-13", fs292],
  ["reguli-fraze-15", "pause"],
  ["reguli-fraze-16", [{ talentId: "tal_dan_badea", projectId: "prj_iumor_s14_ep07", role: "co_host" }]],
  ["reguli-fraze-21", common],
  ["reguli-fraze-24", "pause"],
  ["reguli-fraze-26", "pause"],
  ["reguli-fraze-30", [{ talentId: "tal_mihai_bobonete", projectId: "prj_da_bravo_ep_99", role: "host" }]],
  ["reguli-fraze-31", guests("prj_mcn_2025_s2ep09", "tal_catalin_bordea")],
  ["reguli-teste-82", [morar]],
  ["reguli-teste-83", fs292],
  ["reguli-teste-84", [...fs292, morar]],
  ["reguli-teste-197", [
    { ...guests("prj_afg_ep68_alex_velea", "tal_alex_velea")[0], host: "tal_micutzu" },
    { ...guests("prj_fs_292", "tal_alex_velea")[0], host: "tal_mihai_morar" },
    { ...guests("prj_mcn_ep09_bromania", "tal_bromania")[0], host: "tal_micutzu" },
    { ...guests("prj_fs_1", "tal_bromania")[0], host: "tal_mihai_morar" },
  ]],
]);

export function scoreEpisode(row: Awaited<ReturnType<typeof inspectQuestion>>, ms: number): Measurement {
  const { id, parsed, paused, answer } = row;
  const expected = episodeChecks.get(id);
  if (!expected) throw Error("Missing episode check " + id);
  const actual = parsed.query;
  if (expected === "pause") return { id, ms, actual, kind: "pause", paused, pass: paused && !answer && !!actual.unverified.length };
  const facts = answer?.facts ?? [];
  const ids = facts.map(f => f.talentId).sort();
  const results = isDeepStrictEqual(ids, [...new Set(expected.map(c => c.talentId))].sort());
  const intent = actual.intent === "facts" && actual.resultType === "people";
  const evidence = results && facts.every(({ talentId, credits }) => {
    const required = expected.filter(c => c.talentId === talentId);
    return credits.length === required.length && required.every(({ projectId, role, host }) =>
      credits.some(c => c.projectId === projectId && c.role === role && c.type === "episode" && c.sources.length &&
        (!host || c.collaborators.some(t => t.talentId === host && (t.role === "host" || t.role === "co_host")))));
  });
  const condition = actual.condition;
  const criteria = condition && "and" in condition ? condition.and : [condition];
  const platform = id !== "reguli-teste-83" || actual.platforms.includes("tiktok") ||
    criteria.some(c => c && "field" in c && c.field === "platforms" && c.value === "tiktok");
  const pass = intent && evidence && platform && !parsed.warnings.length && !answer?.warnings.length;
  return { id, ms, kind: "facts", actual, ids, intent, results, evidence, falseRefusal: paused, pass };
}
