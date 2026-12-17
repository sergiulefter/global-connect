import { projectCapacity } from "./capacity";
import type { EngineResult, Opportunity } from "../shared/opportunity";
import { projectPlacement, type Query } from "../shared/query";
import type { Project } from "../shared/records";
import { selectCandidates } from "./candidates";
import type { DataIndex } from "./indexData";
import { rank } from "./order";
import { peopleOpportunities } from "./people";
import { projectGroupOpportunities } from "./projectGroups";
import { resolveProfile } from "./profiles";
import { buildTarget } from "./target";

/** Evaluate the fixed set on each Open Project before cutting the list. */
export function projectsForTalent(query: Query, projects: Project[], index: DataIndex, today: string): EngineResult {
  const hidden = { unavailable: 0, exclusivity: 0, restriction: 0 };
  const ids = [query.anchorId!, ...query.additionalTalentIds].sort();
  const { periodStart, periodEnd } = query;
  if (periodStart && periodEnd && ids.some((id) => index.unavailabilityOf(id)
    .some((row) => row.startDate <= periodEnd && row.endDate >= periodStart))) {
    return { opportunities: [], hidden, warnings: ["anchor_unavailable"] };
  }
  const opportunities: Opportunity[] = [];
  const capacity = { kind: "projects" as const, incompatible: 0, unknown: 0 };
  for (const { id, title, type, status, startDate, endDate } of projects) {
    if (status === "finished" || (endDate && endDate < today)) continue;
    if (periodEnd && startDate > periodEnd) continue;
    if (periodStart && endDate && endDate < periodStart) continue;
    if (query.projectType && type !== query.projectType) continue;
    const placement = projectPlacement(query, id);
    const target = buildTarget(placement, index);
    const candidates = selectCandidates(placement, target, index, today, ids);
    if (candidates.hidden.exclusivity) hidden.exclusivity++;
    else if (candidates.hidden.restriction) hidden.restriction++;
    if (candidates.ids.length !== ids.length) continue;
    const score = ids.length === 1 ? peopleOpportunities : projectGroupOpportunities;
    // The named Talents always join as a set. Missing data permits
    // exploration only when neither a Role nor confirmed places were asked for.
    const check = projectCapacity({
      ...placement, simultaneous: query.simultaneous || !!target.roles || query.roles.length > 0,
    }, index);
    const [fit] = score(candidates.ids, target, placement, index, today, check.assign);
    if (check.report.blocked) {
      if (target.roles) capacity.incompatible++;
      else capacity.unknown++;
    }
    if (!fit) continue;
    opportunities.push({
      ...fit, id, project: { id, title, type, status, profile: resolveProfile(query.profile, type) },
    });
  }
  return { opportunities: rank(opportunities, query.limit, () => 0), hidden, warnings: [],
    ...((capacity.incompatible || capacity.unknown) && { capacity }) };
}
