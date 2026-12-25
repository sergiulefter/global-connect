import { isDeepStrictEqual } from "node:util";
import { runEngine } from "../../engine/engine";
import type { Condition } from "../../shared/condition";
import type { ActiveData } from "../../shared/activeData";
import { fillQueryDefaults, type QueryInput } from "../../shared/query";
import type { Measurement } from "./evaluation";
import type { inspectQuestion } from "./regressionArchive";

// Independent references for reviewed casting questions. A compatible
// top ten today can still hide a spurious restriction on future candidates.
const campaign: QueryInput = {
  resultType: "people", projectType: "brand_campaign", talentTypes: ["singer"],
  condition: { history: { projectId: "prj_nibiru", scope: "descendants" } },
};
const vocals = (withTalentId: string): QueryInput => ({
  anchorType: "talent", anchorId: "tal_feli",
  condition: { history: { withTalentId, types: ["song", "music_video"], status: "finished",
    roles: ["lead", "featured"], withRoles: ["lead", "featured"] } },
});

const live: Condition = { field: "skillIds", value: "skl_live_singing" };
const improv: Condition = { field: "skillIds", value: "skl_improvisation" };
const minimum = (condition: Condition) => ({ operator: "at_least" as const, count: 1, condition });
const separate: QueryInput = { positions: [live, improv] };
const credits: Condition[] = [{ history: { types: ["song"] } }, { history: { types: ["music_video"] } }];
const choices = [
  fillQueryDefaults({ roles: ["guest"], condition: { and: credits } }),
  fillQueryDefaults({ roles: ["guest"], positions: credits }),
];

export const filterChecks = new Map<string, QueryInput | "guest_credits">([
  ["reguli-teste-44", campaign],
  ["reguli-teste-45", campaign],
  ["reguli-teste-48", { roleSlots: ["host", "guest"] }],
  ["reguli-teste-63", vocals("tal_feli")],
  ["reguli-teste-66", vocals("tal_feli")],
  ["reguli-teste-67", vocals("tal_feli")],
  ["reguli-teste-68", vocals("tal_feli")],
  ["reguli-teste-79", vocals("tal_smiley")],
  ["reguli-teste-80", {
    anchorType: "talent", anchorId: "tal_feli", talentTypes: ["singer"],
    condition: { history: { types: ["song", "music_video"], roles: ["lead", "featured"], min: 2, status: "finished" } },
  }],
  ["reguli-teste-103", { anchorType: "talent", anchorId: "tal_delia", collaboration: "worked_before" }],
  ["reguli-teste-107", { roles: ["guest"], condition: { history: { min: 1 } } }],
  ["reguli-teste-108", { roles: ["guest"], groupConditions: [minimum({ history: { withTalentId: "tal_mira" } })] }],
  ["reguli-teste-110", { groupSize: 3, roles: ["guest"],
    groupConditions: [{ operator: "exactly", count: 1, condition: { field: "external", value: "yes" } }] }],
  ["reguli-teste-133", separate],
  ["reguli-teste-134", separate],
  ["reguli-teste-135", { groupConditions: [minimum(live), minimum(improv)] }],
  ["reguli-teste-136", "guest_credits"],
  ["reguli-teste-137", { positions: [
    { and: [{ field: "genreIds", value: "gen_trap" }, live] },
    { and: [{ field: "genreIds", value: "gen_comedy" }, { field: "platforms", value: "tiktok" }] },
  ] }],
  ["reguli-teste-138", { resultType: "groups", anchorType: "talent", anchorId: "tal_inna", groupSize: 3, groupConditions: [minimum(live)] }],
  ["reguli-teste-154", { resultType: "people", projectType: "video_series", skillIds: ["skl_auto_content"] }],
]);

export function scoreFilter(row: Awaited<ReturnType<typeof inspectQuestion>>, ms: number, data: ActiveData, date: string): Measurement {
  const { id, parsed, paused, answer } = row;
  const input = filterChecks.get(id);
  if (!input) throw Error("Missing filter check " + id);
  const actual = parsed.query;
  if (input === "guest_credits") {
    const exactQuery = isDeepStrictEqual(parsed.nearest, choices);
    const pass = paused && !answer && exactQuery && actual.unverified.includes(row.text) &&
      parsed.warnings.some(w => w.code === "out_of_scope" && w.params.reason === input);
    return { id, ms, actual, kind: "probe", exactQuery, paused, pass };
  }
  const reference = fillQueryDefaults(input);
  const exactQuery = isDeepStrictEqual(actual, reference);
  const expected = runEngine(reference, data, date).opportunities;
  const ids = answer?.opportunities.map(o => o.id) ?? [];
  const results = expected.length > 0 && isDeepStrictEqual(ids, expected.map(o => o.id));
  const scores = results && expected.every((o, i) => o.score === answer?.opportunities[i].score);
  const evidence = results && expected.every((o, i) => {
    const card = answer!.opportunities[i];
    return isDeepStrictEqual(o.assignments, card.assignments) && isDeepStrictEqual(o.positionTalentIds, card.positionTalentIds) &&
      isDeepStrictEqual(o.groupEvidence, card.groupEvidence);
  });
  const pass = exactQuery && scores && evidence && !paused && !parsed.warnings.length && !parsed.notApplied.length;
  return { id, ms, actual, kind: "probe", ids, exactQuery, results, scores, evidence, pass };
}
