import type { OpeningCheck } from "./capacity";
import type { Member, Opportunity, ReasonOf } from "../shared/opportunity";
import type { Query } from "../shared/query";
import { pathToTeam } from "./connection";
import type { DataIndex } from "./indexData";
import { opportunityRisks } from "./risks";
import { acceptsPairs, pairCredits, pairEvidence } from "./pairHistory";
import { scorePerson } from "./scorePerson";
import { without } from "./sets";
import type { Target } from "./target";
import { audienceMissingForPerson, opportunityUnknowns } from "./unknowns";

// Steps 3 to 5 of docs/01-architecture/engine.md for Result Type `people`:
// one Opportunity per Candidate.

export function toMember(talentId: string, index: DataIndex): Member {
  const talent = index.talent(talentId);
  return {
    id: talent.id,
    name: talent.name,
    type: talent.type,
    divisionId: talent.divisionId,
    divisionName: index.divisionName(talent.divisionId),
    isExternal: talent.isExternal,
    reach: talent.reach,
    reachTrend: talent.reachTrend,
    energyLevel: talent.energyLevel,
    energyType: talent.energyType,
    communicationStyle: talent.communicationStyle,
    fee: talent.fee,
  };
}

/** Step 3, drop rules 2 and 3. The compared pairs are the Candidate with each Talent of the Team. */
function keptByCollaboration(candidateId: string, target: Target, query: Query, index: DataIndex): boolean {
  if (query.collaboration === "any" || target.team.length === 0) return true;
  const workedWithTeam = target.team.some(
    (memberId) => index.sharedProjects(candidateId, memberId).length > 0,
  );
  return query.collaboration === "worked_before" ? workedWithTeam : !workedWithTeam;
}

export function peopleOpportunities(
  candidateIds: readonly string[],
  target: Target,
  query: Query,
  index: DataIndex,
  today: string,
  checkOpenings?: OpeningCheck,
): Opportunity[] {
  const opportunities: Opportunity[] = [];

  for (const candidateId of candidateIds) {
    if (!keptByCollaboration(candidateId, target, query, index)) continue;

    const rules = query.pairHistory;
    const pairs = rules && target.team.map((id) => ({
      ids: [candidateId, id] as const, history: pairCredits(candidateId, id, rules, index),
    }));
    if (rules && pairs && !acceptsPairs(pairs, rules)) continue;
    const placement = checkOpenings?.([candidateId], []);
    if (placement === null) continue;
    const path = pathToTeam(candidateId, target.team, index);
    const reasons = scorePerson(candidateId, path, target, query, index);
    const roles = reasons.find((r): r is ReasonOf<"roles"> => r.component === "roles");

    opportunities.push({
      id: candidateId,
      ...placement,
      ...(rules && pairs && { pairEvidence: pairEvidence(pairs, rules, index) }),
      score: reasons.reduce((sum, r) => sum + r.points, 0),
      members: [toMember(candidateId, index)],
      fitsRoles: roles?.params.matchedRoles ?? [],
      reasons,
      connectionPaths: path === null ? [] : [path],
      audienceExpansion: [
        {
          talentId: candidateId,
          // What the Candidate has that the Target does not; nothing when the Target has no segments.
          segmentIds:
            target.segments === null ? [] : without(index.segmentsOf(candidateId), target.segments),
        },
      ],
      risks: opportunityRisks(
        {
          payableIds: [candidateId],
          // The compared pairs: the Candidate with each Talent of the Team.
          pairs: target.team.map((memberId) => [candidateId, memberId] as const),
          budget: target.budget,
          targetCase: { candidateId, brandId: target.brandId },
          today,
        },
        index,
      ),
      unknowns: opportunityUnknowns(
        {
          audienceMissingIds: audienceMissingForPerson(candidateId, target.segments !== null, query, index),
          payableIds: [candidateId],
          budget: target.budget,
        },
        query,
        index,
      ),
    });
  }
  return opportunities;
}
