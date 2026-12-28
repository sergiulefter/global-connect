import type { Opportunity } from "../shared/opportunity";

// Step 6 of docs/01-architecture/engine.md: order and cut.

type Ranked = { item: { id: string; score: number }; reach: number };

export const compareRank = (a: Ranked, b: Ranked): number =>
  b.item.score - a.item.score ||
  b.reach - a.reach ||
  (a.item.id < b.item.id ? -1 : a.item.id > b.item.id ? 1 : 0);

/**
 * Score descending, then Reach descending, then id ascending (plain string
 * order); the first `limit` are kept. Reach never changes a score: between
 * two Opportunities with the same score, the larger audience comes first
 * instead of the earlier id.
 *
 * @param reachOf The sum of the members' Reach; an unknown Reach counts as 0.
 */
export function rank<T extends { id: string; score: number }>(
  items: readonly T[],
  limit: number,
  reachOf: (item: T) => number,
): T[] {
  return items
    .map((item) => ({ item, reach: reachOf(item) }))
    .sort(compareRank)
    .slice(0, limit)
    .map(({ item }) => item);
}

/** Explain two returned Opportunities without modifying their scores or display order.
 * Project searches keep the cast fixed and use Project id directly after score. */
export function explainOrder(a: Opportunity, b: Opportunity) {
  const ranked = (item: Opportunity) => ({
    item, reach: item.project ? 0 : item.members.reduce((sum, member) => sum + (member.reach ?? 0), 0),
  });
  const left = ranked(a), right = ranked(b);
  const [first, second] = compareRank(left, right) <= 0 ? [left, right] : [right, left];
  const gap = first.item.score - second.item.score;
  const by = gap ? "score" : first.reach !== second.reach ? "reach" : "id";

  // Compare actual contributions, including neutral points. The profiles may have different maxima.
  const differences = first.item.reasons.flatMap(reason => {
    const other = second.item.reasons.find(r => r.component === reason.component);
    if (!other || reason.points === other.points) return [];
    return [{ reason, other, delta: reason.points - other.points }];
  });
  const home = differences.find(d => d.reason.component === "home")?.delta ?? 0;
  return {
    first, second, by,
    homeDecides: gap > 0 && home >= gap,
    homeOnly: gap > 0 && home > 0 && differences.length === 1,
    ahead: differences.filter(d => d.delta > 0).sort((x, y) => y.delta - x.delta)[0],
    behind: differences.filter(d => d.delta < 0).sort((x, y) => x.delta - y.delta)[0],
  };
}
