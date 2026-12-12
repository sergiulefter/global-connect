import { fraction, ZERO, type Fraction } from "./fraction";

// Every list the Engine returns is sorted ascending by plain string order
// (code units, the same on every machine), unless engine.md gives another
// order. Never `localeCompare`: it depends on the machine's language.

export const sorted = <T extends string>(items: Iterable<T>): T[] => [...items].sort();

/** The items of `a` that are also in `b`, ascending. */
export const shared = <T extends string>(a: ReadonlySet<T>, b: ReadonlySet<T>): T[] =>
  sorted([...a].filter((item) => b.has(item)));

/** The items of `a` that are not in `b`, ascending. */
export const without = <T extends string>(a: ReadonlySet<T>, b: ReadonlySet<T>): T[] =>
  sorted([...a].filter((item) => !b.has(item)));

/** Sizes of the intersection and of the union. */
export function overlap<T>(a: ReadonlySet<T>, b: ReadonlySet<T>): { shared: number; total: number } {
  let sharedCount = 0;
  for (const item of a) if (b.has(item)) sharedCount++;
  return { shared: sharedCount, total: a.size + b.size - sharedCount };
}

/** J(X, Y): intersection over union; 0 when the union is empty. */
export function jaccard<T>(a: ReadonlySet<T>, b: ReadonlySet<T>): Fraction {
  const { shared: sharedCount, total } = overlap(a, b);
  return total === 0 ? ZERO : fraction(sharedCount, total);
}
