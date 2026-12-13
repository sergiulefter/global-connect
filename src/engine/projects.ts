import type { EngineResult, Opportunity } from "../shared/opportunity";
import type { Query } from "../shared/query";
import type { Project } from "../shared/records";
import { selectCandidates } from "./candidates";
import type { DataIndex } from "./indexData";
import { rank } from "./order";
import { peopleOpportunities } from "./people";
import { resolveProfile } from "./profiles";
import { buildTarget } from "./target";

/** Invert a Project search before ranking. A Talent can fit a Project
 * even if ten other Talents would score higher for that same Project. */
export function projectsForTalent(query: Query, projects: Project[], index: DataIndex, today: string): EngineResult {
  const hidden = { unavailable: 0, exclusivity: 0, restriction: 0 };
  const talentId = query.anchorId!;
  const { periodStart, periodEnd } = query;
  if (periodStart && periodEnd && index.unavailabilityOf(talentId)
    .some((row) => row.startDate <= periodEnd && row.endDate >= periodStart)) {
    return { opportunities: [], hidden, warnings: ["anchor_unavailable"] };
  }
  const opportunities: Opportunity[] = [];
  const roles = index.rolesOf(talentId);
  for (const { id, title, type, status, startDate, endDate } of projects) {
    if (status === "finished" || (endDate && endDate < today)) continue;
    if (periodEnd && startDate > periodEnd) continue;
    if (periodStart && endDate && endDate < periodStart) continue;
    if (query.projectType && type !== query.projectType) continue;
    const placement: Query = { ...query, anchorType: "project", anchorId: id, resultType: "people" };
    const target = buildTarget(placement, index);
    if (target.roles || query.roles.length) {
      if (![...roles].some((role) => target.roles?.has(role) &&
        (!query.roles.length || query.roles.includes(role)))) continue;
    }
    const candidates = selectCandidates(placement, target, index, today, [talentId]);
    hidden.exclusivity += candidates.hidden.exclusivity;
    hidden.restriction += candidates.hidden.restriction;
    const [fit] = peopleOpportunities(candidates.ids, target, placement, index, today);
    if (!fit) continue;
    opportunities.push({
      ...fit, id, project: { id, title, type, status, profile: resolveProfile(query.profile, type) },
    });
  }
  return { opportunities: rank(opportunities, query.limit, () => 0), hidden, warnings: [] };
}
