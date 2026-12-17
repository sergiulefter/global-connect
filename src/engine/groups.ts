import { countedMembers } from "./groupConditions";
import { weights } from "./profiles";
import type { Role } from "../shared/enums";
import type { Opportunity } from "../shared/opportunity";
import type { Query } from "../shared/query";
import { connectionPath } from "./connection";
import type { DataIndex } from "./indexData";
import { compareRank } from "./order";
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

export type Group = { id: string; score: number; memberIds: string[]; assignments?: Opportunity["assignments"]; groupEvidence?: Opportunity["groupEvidence"] };

/** Try each eligible member in id order. A flexible Talent may need to
 * take the later slot so that a specialist can take the earlier one. */
function assign(ids: string[], slots: Role[], index: DataIndex) {
  const assignments: { talentId: string; role: Role }[] = [];
  function visit(i: number): boolean {
    if (i === slots.length) return true;
    const role = slots[i];
    for (const talentId of ids) {
      if (!index.rolesOf(talentId).has(role) || assignments.some((a) => a.talentId === talentId)) continue;
      assignments.push({ talentId, role });
      if (visit(i + 1)) return true;
      assignments.pop();
    }
    return false;
  }
  return visit(0) ? assignments : null;
}

/** Score every eligible group, retaining at most the Query limit (1 to 10). */
export function rankGroups(
  ids: readonly string[],
  query: Query,
  index: DataIndex,
  table: PairTable,
  pointsOf: (members: string[], pairs: PairScore[]) => number[],
): Group[] {
  const counted = query.groupConditions.length ? countedMembers(query.groupConditions, index) : null;
  const best: { item: Group; reach: number }[] = [];
  function consider(memberIds: string[], pairs: PairScore[]) {
    if (!kept(pairs, query) || (counted && !counted.accepts(memberIds))) return;
    const score = pointsOf(memberIds, pairs).reduce((sum, points) => sum + points, 0);
    const last = best[query.limit - 1];
    if (last && score < last.item.score) return;
    const reach = memberIds.reduce((sum, id) => sum + (index.talent(id).reach ?? 0), 0);
    if (last && score === last.item.score && reach < last.reach) return;
    const item: Group = { id: memberIds.join("+"), memberIds, score };
    const entry = { item, reach };
    if (last && compareRank(entry, last) >= 0) return;
    if (query.roleSlots.length) {
      const assignments = assign(memberIds, query.roleSlots, index);
      if (!assignments) return;
      item.assignments = assignments;
    }
    best.push(entry);
    best.sort(compareRank);
    if (last) best.pop();
  }

  if (query.anchorType === "talent" && query.anchorId !== null) {
    // At most two Candidates here, and the Anchor may sort between them.
    for (const choice of combinations(ids, query.groupSize - 1)) {
      const members = sorted([query.anchorId, ...choice]);
      consider(members, pairsOf(members).map(([a, b]) => table(a, b)));
    }
  } else if (ids.length >= query.groupSize) {
    // Each pair occurs in many triples. Look it up once, then walk the
    // lower triangle in id order without building the list of triples.
    const rows = ids.map((b, j) => ids.slice(0, j).map((a) => table(a, b)));
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const ab = rows[j][i];
        if (query.groupSize === 2) {
          consider([ids[i], ids[j]], [ab]);
          continue;
        }
        for (let k = j + 1; k < ids.length; k++) {
          consider([ids[i], ids[j], ids[k]], [ab, rows[k][i], rows[k][j]]);
        }
      }
    }
  }
  return best.map(({ item }) => counted ? { ...item, groupEvidence: counted.evidence(item.memberIds) } : item);
}

/** Step 5 for one group. */
function toOpportunity(
  group: Group,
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
    ...(group.groupEvidence && { groupEvidence: group.groupEvidence }),
    ...(group.assignments && { assignments: group.assignments }),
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
  const max = weights(query.profile, target.projectType);
  const groups = rankGroups(candidateIds, query, index, table, (_, pairs) => groupPoints(pairs, max));
  return groups.map((group) => toOpportunity(group, anchorId, table, target, query, index, today));
}
