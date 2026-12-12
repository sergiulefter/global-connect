import type { ConnectionPath, Opportunity, ReasonOf } from "../shared/opportunity";
import type { Query } from "../shared/query";
import { connectionPath, pathToTeam } from "./connection";
import { combinations, kept, pairsOf } from "./groups";
import type { DataIndex } from "./indexData";
import { rank } from "./order";
import { pairTable, type PairTable } from "./pairs";
import { toMember } from "./people";
import { overBudget, pairBrandConflicts, reachGap, recentCollaboration, targetBrandConflict } from "./risks";
import { personParts, type PersonParts } from "./scorePerson";
import { projectGroupPoints, projectGroupReasons } from "./scoreProjectGroup";
import { sorted } from "./sets";
import type { Target } from "./target";
import { opportunityUnknowns } from "./unknowns";

// Steps 3 to 6 of docs/01-architecture/engine.md for a group with a Project
// Anchor: 2 or 3 Candidates proposed together for the Project. Each member
// is compared with the Project as with `people`; the compared pairs are the
// pairs of members, as with every group, and the Team is not part of them.
// As in groups.ts, every group is scored and only the kept ones are explained.

type Group = { id: string; score: number; memberIds: string[] };

/** Step 5 for one group. */
function toOpportunity(
  group: Group,
  partsOf: (talentId: string) => PersonParts,
  table: PairTable,
  target: Target,
  query: Query,
  index: DataIndex,
  today: string,
): Opportunity {
  const { memberIds } = group;
  const pairs = pairsOf(memberIds);
  const parts = memberIds.map(partsOf);
  const reasons = projectGroupReasons(
    memberIds,
    parts,
    pairs.map(([a, b]) => table(a, b)),
    target,
    query,
    index,
  );
  const roles = reasons.find((r): r is ReasonOf<"roles"> => r.component === "roles");
  // The way in: each member's one path to the Team, as with `people`.
  const toTeam = memberIds
    .map((id) => pathToTeam(id, target.team, index))
    .filter((path): path is ConnectionPath => path !== null);

  return {
    id: group.id,
    score: group.score,
    members: memberIds.map((id) => toMember(id, index)),
    fitsRoles: roles?.params.matchedRoles ?? [],
    memberFitsRoles: memberIds.map((id, i) => ({ talentId: id, roles: parts[i].roles.params.matchedRoles })),
    reasons,
    // How the members know each other first, then the way in.
    connectionPaths: [...pairs.map(([a, b]) => connectionPath(a, b, index)), ...toTeam],
    audienceExpansion: memberIds.map((id) => {
      const others = memberIds.filter((other) => other !== id).map(index.segmentsOf);
      const known = target.segments === null ? others : [target.segments, ...others];
      return {
        talentId: id,
        segmentIds: sorted([...index.segmentsOf(id)].filter((s) => known.every((set) => !set.has(s)))),
      };
    }),
    // In the order of `opportunityRisks`. The pair Risks are between members
    // only; the Target case is checked for each member.
    risks: [
      ...overBudget(memberIds, target.budget, index),
      ...pairs.flatMap((pair) => pairBrandConflicts(pair, index)),
      ...memberIds.flatMap((id) => targetBrandConflict(id, target.brandId, index)),
      ...pairs.flatMap((pair) => reachGap(pair, index)),
      ...pairs.flatMap((pair) => recentCollaboration(pair, today, index)),
    ],
    unknowns: opportunityUnknowns(
      {
        // As with `people`: a member's Audience Segments are needed only when the Target has some.
        audienceMissingIds:
          target.segments === null ? [] : memberIds.filter((id) => index.segmentsOf(id).size === 0),
        payableIds: memberIds,
        budget: target.budget,
      },
      query,
      index,
    ),
  };
}

export function projectGroupOpportunities(
  /** The Candidates of step 2, ascending: nobody of the Team, nobody with a Restriction with it. */
  candidateIds: readonly string[],
  target: Target,
  query: Query,
  index: DataIndex,
  today: string,
): Opportunity[] {
  const table = pairTable(target, query, index);
  // A Candidate is compared with the Project once and used by every group it is part of.
  const scoredParts = new Map<string, PersonParts>();
  const partsOf = (talentId: string): PersonParts => {
    let parts = scoredParts.get(talentId);
    if (parts === undefined) scoredParts.set(talentId, (parts = personParts(talentId, target, query, index)));
    return parts;
  };

  const scored: Group[] = [];
  for (const memberIds of combinations(candidateIds, query.groupSize)) {
    const pairs = pairsOf(memberIds).map(([a, b]) => table(a, b));
    // The drop rules of `groups`: Restriction, collaboration, differentDivisions.
    if (!kept(pairs, query)) continue;
    scored.push({
      id: memberIds.join("+"),
      score: projectGroupPoints(memberIds.map(partsOf), pairs).reduce((sum, points) => sum + points, 0),
      memberIds,
    });
  }

  const reachOf = (group: Group) => group.memberIds.reduce((sum, id) => sum + (index.talent(id).reach ?? 0), 0);
  return rank(scored, query.limit, reachOf).map((group) =>
    toOpportunity(group, partsOf, table, target, query, index, today),
  );
}
