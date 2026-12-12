import { ACTIVE_DATA_TABLES, type ActiveData } from "../../shared/activeData";

// Compare complete, schema-validated rows. A change to an existing credit
// or a row found only in the live Store requires review before importing.
function canonical(row: Record<string, unknown>) {
  return JSON.stringify(Object.entries(row).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) =>
    [k, k === "updatedAt" && typeof v === "string" ? new Date(v).toISOString() : v]));
}

export function additions(live: ActiveData, seed: ActiveData) {
  const rows = { ...seed };
  let total = 0;
  for (const table of ACTIVE_DATA_TABLES) {
    const pending = new Set(seed[table].map(canonical));
    for (const row of live[table]) {
      if (!pending.delete(canonical(row))) throw new Error(`Store differs from cumulative seed in ${table}. Review changes first.`);
    }
    Object.assign(rows, { [table]: seed[table].filter((row) => pending.has(canonical(row))) });
    total += pending.size;
  }
  return { rows, total };
}
