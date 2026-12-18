import type { PairHistory, PairKind } from "../shared/query";
import type { DataIndex } from "./indexData";
import { projectCredit } from "./projectFacts";

export type PairCredits = {
  ids: readonly [string, string];
  history?: Partial<Record<PairKind, string>>;
};

function qualifies(kind: PairKind, id: string, a: string, b: string, index: DataIndex) {
  const { type } = index.project(id);
  if (kind === "entertainment") {
    return type === "episode" || type === "video_series" || type === "live_show" || type === "film";
  }
  if (kind === "podcast") {
    return (type === "episode" || type === "video_series") && [id, ...index.history.ancestors(id)]
      .some((key) => index.projectGenres(key).has("gen_podcast_interview"));
  }
  if (type !== "song" && type !== "music_video") return false;
  const first = index.creditRole(id, a);
  const second = index.creditRole(id, b);
  const singsA = first === "lead" || first === "featured";
  const singsB = second === "lead" || second === "featured";
  if (kind === "performance") return singsA && singsB;
  if (kind === "direction" && type !== "music_video") return false;
  const role = kind === "production" ? "producer" : "director";
  return (first === role && singsB) || (second === role && singsA);
}

// Pair tables cache the Project ids. Build the full credits only after ranking.
export function pairCredits(a: string, b: string, rules: PairHistory, index: DataIndex) {
  const history: Partial<Record<PairKind, string>> = {};
  for (const id of index.sharedProjects(a, b)) {
    for (const { kind } of rules) {
      const current = history[kind];
      if (current && index.project(current).startDate >= index.project(id).startDate) continue;
      if (qualifies(kind, id, a, b, index)) history[kind] = id;
    }
  }
  return history;
}

export function acceptsPairs(pairs: readonly PairCredits[], rules: PairHistory) {
  return pairs.length > 0 && rules.every(({ kind, mode }) =>
    pairs.some(({ history }) => history?.[kind] !== undefined) === (mode === "worked_before"));
}

export function pairEvidence(pairs: readonly PairCredits[], rules: PairHistory, index: DataIndex) {
  return rules.map(({ kind }) => ({
    kind,
    credits: pairs.flatMap(({ ids, history }) => {
      const id = history?.[kind];
      return id ? [projectCredit(id, [...ids], index)] : [];
    }),
  }));
}
