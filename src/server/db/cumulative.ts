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

type Row = Record<string, unknown>;

// The composite keys match schema.ts. A different Role on a Project
// credit is a correction, while another open Role is a distinct row.
function identity(table: keyof ActiveData, row: Row) {
  if ("id" in row) return String(row.id);
  return canonical(Object.fromEntries(Object.entries(row)
    .filter(([key]) => key !== "count" && !(table === "projectTalents" && key === "role"))));
}

export function reconcile(live: ActiveData, seed: ActiveData, baseline?: ActiveData) {
  const review: { table: keyof ActiveData; key: string; kind: "correction" | "withdrawal" | "conflict" | "local";
    fields: string[] }[] = [];
  const merged = { ...live };
  for (const table of ACTIVE_DATA_TABLES) {
    const index = (snapshot?: ActiveData) => new Map<string, Row>((snapshot?.[table] ?? [])
      .map((r): [string, Row] => [identity(table, r), r]));
    const active = index(live), incoming = index(seed), prior = index(baseline);
    const added = [];
    const same = (a?: Row, b?: Row) => a && b ? canonical(a) === canonical(b) : a === b;
    for (const key of new Set([...active.keys(), ...incoming.keys()])) {
      const current = active.get(key), next = incoming.get(key), old = prior.get(key);
      if (same(current, next)) continue;
      if (!current && next && !old) {
        added.push(next);
        continue;
      }
      const fields = Object.keys({ ...current, ...next }).filter((field) =>
        !same({ [field]: current?.[field] }, { [field]: next?.[field] }));
      const kind = baseline && same(old, next) ? "local"
        : baseline && !same(old, current) ? "conflict"
        : !next ? "withdrawal" : "correction";
      review.push({ table, key, kind, fields });
    }
    Object.assign(merged, { [table]: [...live[table], ...added] });
  }
  return { merged, review, blocked: review.some((change) => change.kind !== "local") };
}
