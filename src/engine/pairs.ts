import type { Query } from "../shared/query";
import { connectionDistance } from "./connection";
import { hasExperience } from "./experience";
import { fraction, ZERO, type Fraction } from "./fraction";
import type { DataIndex } from "./indexData";
import { jaccard, overlap } from "./sets";
import type { Target } from "./target";
import { audienceValue, connectionValue, genreValueBetweenTalents, MAX_POINTS, platformValue } from "./values";

// With Result Type `groups` every component is computed for each pair of
// Talents and the group takes the mean (docs/01-architecture/engine.md,
// step 4). A pair is scored once and used by every group it is part of:
// with 60 Talents there are 1,770 pairs and 34,220 groups of three.

/**
 * One compared pair. Each Talent is compared with the other as if the other
 * were a Talent Anchor. A value of null means the component does not apply
 * to this pair, and the pair counts 0.5 in the mean: one of the two has no
 * Audience Segment, no Genre or no Platform, or the Query has no projectType.
 */
export type PairScore = {
  /** The two Talents, the smaller id first. */
  ids: readonly [string, string];
  audience: Fraction | null;
  connection: Fraction;
  genre: Fraction | null;
  experience: Fraction | null;
  platform: Fraction | null;
  home: Fraction;
  distance: 1 | 2 | null;
  /** The two share at least one Project. */
  workedTogether: boolean;
  restricted: boolean;
  sameDivision: boolean;
};

/** For a Project, repeated work in a small cast is stronger evidence of interaction. */
function projectConnectionValue(
  a: string,
  b: string,
  distance: PairScore["distance"],
  anchorId: string,
  index: DataIndex,
): Fraction {
  const max = MAX_POINTS.connection;
  if (distance === null) return ZERO;
  if (distance === 2) return fraction(4, max);

  const shared = index.sharedProjects(a, b);
  // A host can be credited on both a series and each of its episodes.
  const parents = new Set(shared.map((id) => index.project(id).parentId));
  let points = 6;
  for (const id of shared) {
    if (parents.has(id) || id === anchorId || index.project(id).parentId === anchorId) continue;
    points += index.talentsOn(id).size <= 3 ? 6 : 1;
  }
  return fraction(Math.min(points, max), max);
}

export function scorePair(a: string, b: string, target: Target, query: Query, index: DataIndex): PairScore {
  const ids = a < b ? ([a, b] as const) : ([b, a] as const);
  const [first, second] = ids.map((id) => index.talent(id));
  const both = <T>(of: (id: string) => ReadonlySet<T>) =>
    of(a).size > 0 && of(b).size > 0 ? ([of(a), of(b)] as const) : null;

  const segments = both(index.segmentsOf);
  const genres = both(index.genresOf);
  const platforms = both(index.platformsOf);
  const distance = connectionDistance(a, b, index);
  const { projectType } = target;
  // Project groups compute experience separately for each member.
  const experienced =
    projectType === null ? 0 : ids.filter((id) => hasExperience(id, projectType, null, index)).length;
  const internal = [first, second].filter((talent) => !talent.isExternal).length;

  return {
    ids,
    audience: segments === null ? null : audienceValue(query.goal, jaccard(...segments)),
    connection: query.anchorType === "project" && query.anchorId !== null && query.resultType === "groups"
      ? projectConnectionValue(a, b, distance, query.anchorId, index)
      : connectionValue(distance),
    genre: genres === null ? null : genreValueBetweenTalents(jaccard(...genres)),
    experience: projectType === null ? null : fraction(experienced, 2),
    platform: platforms === null ? null : platformValue(overlap(...platforms).shared),
    home: fraction(internal, 2),
    distance,
    workedTogether: distance === 1,
    restricted: index.restricted(a, b),
    sameDivision: first.divisionId === second.divisionId,
  };
}

/** Looks a pair up, in either order of the two Talents. */
export type PairTable = (a: string, b: string) => PairScore;

/** Scores each pair the first time it is asked for and keeps it for the rest of the run. */
export function pairTable(target: Target, query: Query, index: DataIndex): PairTable {
  const table = new Map<string, Map<string, PairScore>>();
  return (a, b) => {
    const [first, second] = a < b ? [a, b] : [b, a];
    let row = table.get(first);
    if (row === undefined) table.set(first, (row = new Map()));
    let pair = row.get(second);
    if (pair === undefined) row.set(second, (pair = scorePair(first, second, target, query, index)));
    return pair;
  };
}
