import type { Query } from "../shared/query";
import { pairCredits, type PairCredits } from "./pairHistory";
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
export type PairScore = PairCredits & {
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
  const parents = new Set(shared.flatMap((id) => [...index.history.ancestors(id)]));
  let points = 6;
  for (const id of shared) {
    if (parents.has(id) || id === anchorId || index.history.ancestors(id).has(anchorId)) continue;
    points += index.teamOn(id).size <= 3 ? 6 : 1;
  }
  return fraction(Math.min(points, max), max);
}

/** These inputs depend on the Talent and the Query, never on the other Talent. */
function pairMember(id: string, target: Target, index: DataIndex) {
  return {
    talent: index.talent(id),
    segments: index.segmentsOf(id),
    genres: index.genresOf(id),
    platforms: index.platformsOf(id),
    experienced: target.projectType === null ? null : hasExperience(id, target.projectType, null, index),
  };
}

type PairMember = ReturnType<typeof pairMember>;

function compareMembers(first: PairMember, second: PairMember, query: Query, index: DataIndex): PairScore {
  const a = first.talent.id;
  const b = second.talent.id;
  const distance = connectionDistance(a, b, index);
  const internal = Number(!first.talent.isExternal) + Number(!second.talent.isExternal);
  return {
    ids: [a, b],
    ...(query.pairHistory && { history: pairCredits(a, b, query.pairHistory, index) }),
    audience: first.segments.size && second.segments.size
      ? audienceValue(query.goal, jaccard(first.segments, second.segments)) : null,
    connection: query.connectionPreference === "auto" && query.resultType === "groups" &&
      query.anchorType === "project" && query.anchorId !== null
      ? projectConnectionValue(a, b, distance, query.anchorId, index)
      : connectionValue(distance, query.connectionPreference),
    genre: first.genres.size && second.genres.size
      ? genreValueBetweenTalents(jaccard(first.genres, second.genres)) : null,
    experience: first.experienced === null ? null : fraction(Number(first.experienced) + Number(second.experienced), 2),
    platform: first.platforms.size && second.platforms.size
      ? platformValue(overlap(first.platforms, second.platforms).shared) : null,
    home: fraction(internal, 2),
    distance,
    workedTogether: distance === 1,
    restricted: index.restricted(a, b),
    sameDivision: first.talent.divisionId === second.talent.divisionId,
  };
}

export function scorePair(a: string, b: string, target: Target, query: Query, index: DataIndex): PairScore {
  return pairTable(target, query, index)(a, b);
}

/** Looks a pair up, in either order of the two Talents. */
export type PairTable = (a: string, b: string) => PairScore;

/** Scores each pair the first time it is asked for and keeps it for the rest of the run. */
export function pairTable(target: Target, query: Query, index: DataIndex): PairTable {
  const members = new Map<string, PairMember>();
  const member = (id: string) => {
    let value = members.get(id);
    if (value === undefined) members.set(id, (value = pairMember(id, target, index)));
    return value;
  };
  const table = new Map<string, Map<string, PairScore>>();
  return (a, b) => {
    const [first, second] = a < b ? [a, b] : [b, a];
    let row = table.get(first);
    if (row === undefined) table.set(first, (row = new Map()));
    let pair = row.get(second);
    if (pair === undefined) row.set(second, (pair = compareMembers(member(first), member(second), query, index)));
    return pair;
  };
}
