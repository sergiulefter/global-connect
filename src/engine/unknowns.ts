import type { Unknown } from "../shared/opportunity";
import type { Query } from "../shared/query";
import type { DataIndex } from "./indexData";

// Unknowns (docs/01-architecture/engine.md, step 5): information the Engine
// needed and did not have.

/**
 * The Unknowns of one Opportunity: `audience_missing` first, then
 * `fee_missing`, then `availability_not_checked`; Talents in the order given.
 */
export function opportunityUnknowns(
  input: {
    /** The Talents whose Audience Segments the `audience` component needed and did not find. */
    audienceMissingIds: readonly string[];
    /** The Opportunity's Talents, without a Talent Anchor: its Fee is not part of the sum. */
    payableIds: readonly string[];
    budget: number | null;
  },
  query: Query,
  index: DataIndex,
): Unknown[] {
  const unknowns: Unknown[] = [];
  for (const talentId of new Set(input.audienceMissingIds)) {
    unknowns.push({ code: "audience_missing", params: { talentId } });
  }
  if (input.budget !== null) {
    for (const talentId of input.payableIds) {
      if (index.talent(talentId).fee === null) {
        unknowns.push({ code: "fee_missing", params: { talentId } });
      }
    }
  }
  if (query.periodStart === null) {
    unknowns.push({ code: "availability_not_checked", params: {} });
  }
  return unknowns;
}

/**
 * With `people`: whose Audience Segments were needed and missing. A Talent
 * Anchor with none makes `audience` not applicable for every Candidate, and
 * the card says why. A Candidate with none counts only when `audience` is
 * scored, so when the Target has segments.
 */
export function audienceMissingForPerson(
  candidateId: string,
  targetHasSegments: boolean,
  query: Query,
  index: DataIndex,
): string[] {
  if (!targetHasSegments) {
    return query.anchorType === "talent" && query.anchorId !== null ? [query.anchorId] : [];
  }
  return index.segmentsOf(candidateId).size === 0 ? [candidateId] : [];
}
