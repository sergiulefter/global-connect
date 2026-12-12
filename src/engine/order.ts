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
