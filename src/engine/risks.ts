import type { Risk } from "../shared/opportunity";
import type { DataIndex } from "./indexData";
import { sorted } from "./sets";

// Risks (docs/01-architecture/engine.md, step 5). They never change the
// score. `people` and `groups` use the same rules: only the compared pairs
// differ.

type RiskOf<C extends Risk["code"]> = Extract<Risk, { code: C }>;

/** A compared pair, in the order its Risks name the two Talents. */
export type Pair = readonly [string, string];

/** `date` minus a number of days, as `YYYY-MM-DD`. Calendar arithmetic only: no clock. */
export function daysBefore(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day - days)).toISOString().slice(0, 10);
}

/** The sum of the Fees is larger than the budget. A missing Fee counts as 0. */
export function overBudget(
  /** The Opportunity's Talents, without a Talent Anchor. */
  talentIds: readonly string[],
  budget: number | null,
  index: DataIndex,
): RiskOf<"over_budget">[] {
  if (budget === null) return [];
  const totalFee = talentIds.reduce((sum, id) => sum + (index.talent(id).fee ?? 0), 0);
  if (totalFee <= budget) return [];
  return [{ code: "over_budget", params: { talentIds: [...talentIds], totalFee, budget } }];
}

/** The Brands of a Talent's campaigns, by Brand Category. */
function campaignBrandsByCategory(talentId: string, index: DataIndex): Map<string, string[]> {
  const byCategory = new Map<string, string[]>();
  for (const brandId of sorted(index.campaignBrandsOf(talentId))) {
    const categoryId = index.brand(brandId).categoryId;
    byCategory.set(categoryId, [...(byCategory.get(categoryId) ?? []), brandId]);
  }
  return byCategory;
}

/** The two Talents each have a campaign with different Brands of one Brand Category. One Risk per category. */
export function pairBrandConflicts(pair: Pair, index: DataIndex): RiskOf<"brand_category_conflict">[] {
  const mine = campaignBrandsByCategory(pair[0], index);
  const theirs = campaignBrandsByCategory(pair[1], index);
  const risks: RiskOf<"brand_category_conflict">[] = [];
  for (const categoryId of sorted(mine.keys())) {
    const other = theirs.get(categoryId);
    if (other === undefined) continue;
    // Two Talents who worked for the same single Brand do not compete. With
    // two or more Brands between them, every one has a competitor on the other side.
    const brandIds = sorted(new Set([...(mine.get(categoryId) ?? []), ...other]));
    if (brandIds.length < 2) continue;
    risks.push({ code: "brand_category_conflict", params: { talentIds: [...pair], brandIds, categoryId } });
  }
  return risks;
}

/** The Target case: the Candidate has a campaign with a competitor of the Target's Brand. */
export function targetBrandConflict(
  candidateId: string,
  targetBrandId: string | null,
  index: DataIndex,
): RiskOf<"brand_category_conflict">[] {
  if (targetBrandId === null) return [];
  const categoryId = index.brand(targetBrandId).categoryId;
  const competitors = (campaignBrandsByCategory(candidateId, index).get(categoryId) ?? []).filter(
    (brandId) => brandId !== targetBrandId,
  );
  if (competitors.length === 0) return [];
  return [
    {
      code: "brand_category_conflict",
      params: { talentIds: [candidateId], brandIds: [targetBrandId, ...competitors], categoryId },
    },
  ];
}

/** Both Reach known and smaller / larger < 0.1. */
export function reachGap(pair: Pair, index: DataIndex): RiskOf<"reach_gap">[] {
  const a = index.talent(pair[0]).reach;
  const b = index.talent(pair[1]).reach;
  if (a === null || b === null) return [];
  // In whole numbers: smaller / larger < 1/10. Two Reach of 0 are no gap.
  if (Math.min(a, b) * 10 >= Math.max(a, b)) return [];
  return [{ code: "reach_gap", params: { talentIds: [...pair] } }];
}

/** The pair shares a Project dated from `today` minus 365 days to `today`, both included. */
export function recentCollaboration(
  pair: Pair,
  today: string,
  index: DataIndex,
): RiskOf<"recent_collaboration">[] {
  const from = daysBefore(today, 365);
  let recent: { id: string; date: string } | null = null;
  // Shared Projects come ascending by id, so of equal dates the smallest id stays.
  for (const id of index.sharedProjects(pair[0], pair[1])) {
    const date = index.project(id).startDate;
    if (date < from || date > today) continue;
    if (recent === null || date > recent.date) recent = { id, date };
  }
  if (recent === null) return [];
  return [{ code: "recent_collaboration", params: { talentIds: [...pair], projectId: recent.id } }];
}

/**
 * The Risks of one Opportunity, in the order of the table of engine.md;
 * within a code, in the order of the compared pairs, the Target case last.
 */
export function opportunityRisks(
  input: {
    /** The Opportunity's Talents, without a Talent Anchor. */
    payableIds: readonly string[];
    pairs: readonly Pair[];
    budget: number | null;
    /** With `people`: the Candidate and the Target's Brand. Null with `groups`. */
    targetCase: { candidateId: string; brandId: string | null } | null;
    today: string;
  },
  index: DataIndex,
): Risk[] {
  const { pairs, targetCase } = input;
  return [
    ...overBudget(input.payableIds, input.budget, index),
    ...pairs.flatMap((pair) => pairBrandConflicts(pair, index)),
    ...(targetCase === null ? [] : targetBrandConflict(targetCase.candidateId, targetCase.brandId, index)),
    ...pairs.flatMap((pair) => reachGap(pair, index)),
    ...pairs.flatMap((pair) => recentCollaboration(pair, input.today, index)),
  ];
}
