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

/** Each fixed Talent needs a distinct slot. Backtrack for a flexible Talent
 * when the next member can only play the Role we tried first. */
function assignOpenRoles(ids: string[], projectId: string, query: Query, index: DataIndex) {
  const slots = index.openRoles(projectId).filter(({ role }) => !query.roles.length || query.roles.includes(role))
    .map(({ role, count }) => ({ role, count }));
  const assignments: NonNullable<Opportunity["assignments"]> = [];
  function visit(i: number): boolean {
    if (i === ids.length) return true;
    const talentId = ids[i];
    for (const slot of slots) {
      if (!slot.count || !index.rolesOf(talentId).has(slot.role)) continue;
      assignments.push({ talentId, role: slot.role });
      slot.count--;
      if (visit(i + 1)) return true;
      slot.count++;
      assignments.pop();
    }
    return false;
  }
  return visit(0) ? assignments : null;
}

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
  for (const { id, title, type, status, startDate, endDate } of projects) {
    if (status === "finished" || (endDate && endDate < today)) continue;
    if (periodEnd && startDate > periodEnd) continue;
    if (periodStart && endDate && endDate < periodStart) continue;
    if (query.projectType && type !== query.projectType) continue;
    const placement = projectPlacement(query, id);
    const target = buildTarget(placement, index);
    const assignments = target.roles || query.roles.length ? assignOpenRoles(ids, id, query, index) : [];
    if (!assignments) continue;
    const candidates = selectCandidates(placement, target, index, today, ids);
    if (candidates.hidden.exclusivity) hidden.exclusivity++;
    else if (candidates.hidden.restriction) hidden.restriction++;
    if (candidates.ids.length !== ids.length) continue;
    const score = ids.length === 1 ? peopleOpportunities : projectGroupOpportunities;
    const [fit] = score(candidates.ids, target, placement, index, today);
    if (!fit) continue;
    opportunities.push({
      ...fit, id, project: { id, title, type, status, profile: resolveProfile(query.profile, type) },
      ...(assignments.length > 1 && { assignments }),
    });
  }
  return { opportunities: rank(opportunities, query.limit, () => 0), hidden, warnings: [] };
}
