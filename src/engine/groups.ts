import type { Opportunity } from "../shared/opportunity";
import type { Query } from "../shared/query";
import { connectionPath } from "./connection";
import type { DataIndex } from "./indexData";
import { rank } from "./order";
import { pairTable, type PairScore, type PairTable } from "./pairs";
import { toMember } from "./people";
import { opportunityRisks, type Pair } from "./risks";
import { groupPoints, groupReasons } from "./scoreGroup";
import { sorted } from "./sets";
import type { Target } from "./target";
import { opportunityUnknowns } from "./unknowns";

// Steps 3 to 6 of docs/01-architecture/engine.md for Result Type `groups`.
// Every group is scored, but only the groups that stay after the cut get
// their explanation data: 60 Talents make 34,220 groups of three and the
// answer shows `limit` of them.

/** Every combination of `size` of the ids, each ascending when the ids are. */
export function combinations(ids: readonly string[], size: number): string[][] {
  if (size === 0) return [[]];
  return ids.flatMap((id, i) => combinations(ids.slice(i + 1), size - 1).map((rest) => [id, ...rest]));
}

/** The compared pairs of a group: every pair of its Talents, in the order of the ids. */
export const pairsOf = (memberIds: readonly string[]): Pair[] =>
  memberIds.flatMap((a, i) => memberIds.slice(i + 1).map((b) => [a, b] as const));

/** Step 3, the four drop rules. */
export function kept(pairs: readonly PairScore[], query: Query): boolean {
  if (pairs.some((pair) => pair.restricted)) return false;
  const worked = pairs.some((pair) => pair.workedTogether);
  if (query.collaboration === "never_worked" && worked) return false;
  if (query.collaboration === "worked_before" && !worked) return false;
  if (query.differentDivisions && pairs.some((pair) => pair.sameDivision)) return false;
  return true;
}

/** Step 5 for one group. */
function toOpportunity(
  group: { id: string; score: number; memberIds: readonly string[] },
  anchorId: string | null,
  table: PairTable,
  target: Target,
  query: Query,
  index: DataIndex,
  today: string,
): Opportunity {
  const { memberIds } = group;
  const pairs = pairsOf(memberIds);
  // The Fee of a Talent Anchor is not part of the sum: the Anchor is not being hired.
  const payableIds = memberIds.filter((id) => id !== anchorId);

  return {
    id: group.id,
    score: group.score,
    members: memberIds.map((id) => toMember(id, index)),
    fitsRoles: [],
    reasons: groupReasons(
      memberIds,
      pairs.map(([a, b]) => table(a, b)),
      target,
      query,
      index,
    ),
    connectionPaths: pairs.map(([a, b]) => connectionPath(a, b, index)),
    audienceExpansion: memberIds.map((id) => {
      const others = memberIds.filter((other) => other !== id).map(index.segmentsOf);
      return {
        talentId: id,
        segmentIds: sorted([...index.segmentsOf(id)].filter((s) => others.every((set) => !set.has(s)))),
      };
    }),
    risks: opportunityRisks({ payableIds, pairs, budget: target.budget, targetCase: null, today }, index),
    unknowns: opportunityUnknowns(
      {
        // Every pair needs both Talents' Audience Segments.
        audienceMissingIds: memberIds.filter((id) => index.segmentsOf(id).size === 0),
        payableIds,
        budget: target.budget,
      },
      query,
      index,
    ),
  };
}

export function groupOpportunities(
  /** The Candidates of step 2, ascending. A Talent Anchor is not one of them. */
  candidateIds: readonly string[],
  target: Target,
  query: Query,
  index: DataIndex,
  today: string,
): Opportunity[] {
  const anchorId = query.anchorType === "talent" ? query.anchorId : null;
  const table = pairTable(target, query, index);
  const scored: { id: string; score: number; memberIds: string[] }[] = [];

  // With a Talent Anchor every group is the Anchor plus groupSize - 1 Candidates.
  const picked = anchorId === null ? query.groupSize : query.groupSize - 1;
  for (const combination of combinations(candidateIds, picked)) {
    const memberIds = anchorId === null ? combination : sorted([anchorId, ...combination]);
    const pairs = pairsOf(memberIds).map(([a, b]) => table(a, b));
    if (!kept(pairs, query)) continue;
    scored.push({
      id: memberIds.join("+"),
      score: groupPoints(pairs).reduce((sum, points) => sum + points, 0),
      memberIds,
    });
  }

  const reachOf = (group: { memberIds: string[] }) =>
    group.memberIds.reduce((sum, id) => sum + (index.talent(id).reach ?? 0), 0);
  return rank(scored, query.limit, reachOf).map((group) =>
    toOpportunity(group, anchorId, table, target, query, index, today),
  );
}
