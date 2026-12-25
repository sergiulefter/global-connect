import { experienceCondition } from "./projectExperience";
import { evaluate } from "./conditions";
import type { Hidden } from "../shared/opportunity";
import type { Query } from "../shared/query";
import type { Talent } from "../shared/records";
import type { DataIndex } from "./indexData";
import type { Target } from "./target";

// Step 2 of docs/01-architecture/engine.md: start with all Talents and
// remove, in the order of the eight rules. A Talent is counted in `hidden`
// only under the first rule that removes it, and only rules 6, 7 and 8 count.

export type Candidates = {
  /** Ascending by id. */
  ids: string[];
  hidden: Hidden;
  /** A Talent Anchor is itself unavailable in the Query's period: there is no answer. */
  anchorUnavailable: boolean;
};

type Period = { start: string; end: string };

const overlaps = (row: { startDate: string; endDate: string }, period: Period): boolean =>
  row.startDate <= period.end && row.endDate >= period.start;

const anyOf = <T>(wanted: readonly T[], has: ReadonlySet<T>): boolean =>
  wanted.length === 0 || wanted.some((item) => has.has(item));

const oneOf = <T>(wanted: readonly T[], value: T | null): boolean =>
  wanted.length === 0 || (value !== null && wanted.includes(value));

/** Rule 1: the Talents that are part of the Anchor, so never proposed for it. */
function attachedToAnchor(query: Query, index: DataIndex): ReadonlySet<string> {
  if (query.anchorId === null) return new Set();
  if (query.anchorType === "talent") return new Set([query.anchorId]);
  if (query.anchorType !== "project") return new Set();

  const project = index.project(query.anchorId);
  const returning = project.type === "video_series" && project.returningGuests;
  const attached = new Set(returning ? index.teamOn(project.id) : index.talentsOn(project.id));
  if (project.type === "video_series" && !project.returningGuests) {
    // Include all past credits on episodes and guest records on nested series.
    for (const childId of index.history.descendants(project.id)) {
      if (!index.history.realized(childId)) continue;
      for (const talentId of index.talentsOn(childId)) {
        if (index.history.pastAppearance(childId, index.creditRole(childId, talentId)!)) attached.add(talentId);
      }
    }
  }
  return attached;
}

/** Rule 4: the list filters of the Query. */
function passesFilters(talent: Talent, query: Query, index: DataIndex): boolean {
  return (
    oneOf(query.talentTypes, talent.type) &&
    oneOf(query.divisionIds, talent.divisionId) &&
    anyOf(query.genreIds, index.genresOf(talent.id)) &&
    anyOf(query.audienceSegmentIds, index.segmentsOf(talent.id)) &&
    query.skillIds.every((skillId) => index.skillsOf(talent.id).has(skillId)) &&
    anyOf(query.roles, index.rolesOf(talent.id)) &&
    anyOf(query.platforms, index.platformsOf(talent.id)) &&
    oneOf(query.energyLevels, talent.energyLevel) &&
    oneOf(query.communicationStyles, talent.communicationStyle)
  );
}

export function selectCandidates(
  query: Query,
  target: Target,
  index: DataIndex,
  today: string,
  candidateIds: readonly string[] = index.talentIds,
): Candidates {
  const hidden: Hidden = { unavailable: 0, exclusivity: 0, restriction: 0 };
  const period: Period | null =
    query.periodStart !== null && query.periodEnd !== null
      ? { start: query.periodStart, end: query.periodEnd }
      : null;
  // The check period: the Query's period when set; otherwise the single day `today`.
  const checkPeriod: Period = period ?? { start: today, end: today };

  const unavailable = (talentId: string): boolean =>
    period !== null && index.unavailabilityOf(talentId).some((row) => overlaps(row, period));

  if (query.anchorType === "talent" && query.anchorId !== null && unavailable(query.anchorId)) {
    return { ids: [], hidden, anchorUnavailable: true };
  }

  const targetCategory = target.brandId === null ? null : index.brand(target.brandId).categoryId;
  // Rule 7: an Exclusivity held by a different Brand of the Target Brand's Brand Category.
  const heldByCompetitor = (talentId: string): boolean =>
    index.exclusivitiesOf(talentId).some(
      (row) =>
        row.brandId !== target.brandId &&
        index.brand(row.brandId).categoryId === targetCategory &&
        overlaps(row, checkPeriod),
    );

  const attached = attachedToAnchor(query, index);
  const excluded = new Set(query.excludeTalentIds);
  const condition = experienceCondition(query);
  const ids: string[] = [];

  for (const id of candidateIds) {
    const talent = index.talent(id);
    if (attached.has(id)) continue; // rule 1
    if (excluded.has(id)) continue; // rule 2
    if (!query.includeExternal && talent.isExternal) continue; // rule 3
    if (condition && !evaluate(id, condition, index)) continue;
    if (!passesFilters(talent, query, index)) continue; // rule 4
    if (query.anchorType === "genre" && !index.genresOf(id).has(query.anchorId ?? "")) continue; // rule 5
    if (query.anchorType === "segment" && !index.segmentsOf(id).has(query.anchorId ?? "")) continue;
    if (unavailable(id)) {
      hidden.unavailable++; // rule 6
      continue;
    }
    if (targetCategory !== null && heldByCompetitor(id)) {
      hidden.exclusivity++; // rule 7
      continue;
    }
    // Rule 8. A group for a Project Anchor joins the Team as one Candidate does with `people`.
    const joinsTeam = query.resultType === "people" || query.anchorType === "project";
    if (joinsTeam && target.team.some((member) => index.restricted(id, member))) {
      hidden.restriction++;
      continue;
    }
    ids.push(id);
  }

  return { ids, hidden, anchorUnavailable: false };
}
