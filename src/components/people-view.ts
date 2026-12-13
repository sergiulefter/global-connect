import { fillQueryDefaults, type Query } from "@/shared/query";

const defaultLimit = fillQueryDefaults({}).limit;

// Selecting People alone is a browsing choice. Filters can narrow the list,
// but only an Anchor or Project type gives the score a basis for comparison.
export function peopleView(q: Query) {
  if (q.resultType !== "people" || q.intent !== "rank" || q.anchorType || q.projectType || q.unverified.length) {
    return "results";
  }
  const filtered = q.condition || q.periodStart || q.budget !== null || !q.includeExternal ||
    q.talentTypes.length || q.divisionIds.length || q.genreIds.length || q.audienceSegmentIds.length ||
    q.skillIds.length || q.roles.length || q.platforms.length || q.energyLevels.length ||
    q.communicationStyles.length || q.excludeTalentIds.length || q.limit < defaultLimit;
  return filtered ? "filtered" : "browse";
}
