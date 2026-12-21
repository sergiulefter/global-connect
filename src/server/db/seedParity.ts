import { isDeepStrictEqual } from "node:util";
import { ACTIVE_DATA_TABLES, type ActiveData } from "../../shared/activeData";
import { sorted } from "./snapshot";

function canonical(data: ActiveData) {
  const copy = structuredClone(data);
  for (const table of ACTIVE_DATA_TABLES) {
    for (const row of copy[table]) {
      // The Store serializes timestamptz in UTC with milliseconds.
      if ("updatedAt" in row) row.updatedAt = new Date(row.updatedAt).toISOString();
    }
  }
  return sorted(copy);
}

/** Compare a freshly seeded Store before enabling writes or switching traffic. */
export function seedDifferences(seed: ActiveData, store: ActiveData) {
  const expected = canonical(seed);
  const actual = canonical(store);
  return ACTIVE_DATA_TABLES.filter(table => !isDeepStrictEqual(expected[table], actual[table]))
    .map(table => ({ table, expected: expected[table].length, actual: actual[table].length }));
}
