import { isDeepStrictEqual } from "node:util";
import { runEngine } from "../../engine/engine";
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

export const filterChecks = new Map<string, QueryInput>([
  ["reguli-teste-44", campaign],
  ["reguli-teste-45", campaign],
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
  ["reguli-teste-154", { resultType: "people", projectType: "video_series", skillIds: ["skl_auto_content"] }],
]);

export function scoreFilter(row: Awaited<ReturnType<typeof inspectQuestion>>, ms: number, data: ActiveData, date: string): Measurement {
  const { id, parsed, paused, answer } = row;
  const input = filterChecks.get(id);
  if (!input) throw Error("Missing filter check " + id);
  const reference = fillQueryDefaults(input);
  const actual = parsed.query;
  const exactQuery = isDeepStrictEqual(actual, reference);
  const expected = runEngine(reference, data, date).opportunities;
  const ids = answer?.opportunities.map(o => o.id) ?? [];
  const results = expected.length > 0 && isDeepStrictEqual(ids, expected.map(o => o.id));
  const scores = results && expected.every((o, i) => o.score === answer?.opportunities[i].score);
  const pass = exactQuery && scores && !paused && !parsed.warnings.length && !parsed.notApplied.length;
  return { id, ms, actual, kind: "probe", ids, exactQuery, results, scores, pass };
}
