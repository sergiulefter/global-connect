// Step 6 of docs/01-architecture/engine.md: order and cut.

/** Score descending, then id ascending (plain string order); the first `limit` are kept. */
export function rank<T extends { id: string; score: number }>(items: readonly T[], limit: number): T[] {
  return [...items]
    .sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .slice(0, limit);
}
