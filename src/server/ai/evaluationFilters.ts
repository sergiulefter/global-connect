import { isDeepStrictEqual } from "node:util";
import type { Condition, HistoryFilter } from "../../shared/condition";
import type { Query } from "../../shared/query";

type Term = string | { op: "and" | "or"; parts: Term[] };
const unique = (values: string[]) => [...new Set(values)].sort();

// Keep the tree linear. Distribution can grow exponentially, and rewrites
// such as x OR NOT x are unsafe when the Engine returns unknown for x.
function combine(op: "and" | "or", terms: Term[]): Term {
  const parts = terms.flatMap(t => typeof t !== "string" && t.op === op ? t.parts : [t]);
  const byKey = new Map(parts.map(t => [JSON.stringify(t), t]));
  const sorted = [...byKey.keys()].sort().map(key => byKey.get(key)!);
  return sorted.length === 1 ? sorted[0] : { op, parts: sorted };
}

function history(h: HistoryFilter, negative: boolean) {
  // The Engine defaults to EXISTS except for a maximum-only condition.
  let min = h.min ?? (h.max === undefined ? 1 : 0);
  let max = h.max;
  // Complement a one-sided count only. Preserve the difference between
  // counting episodes and checking presence in an archive.
  if (negative && max === undefined && min > 0) {
    max = min - 1;
    min = 0;
    negative = false;
  } else if (negative && min === 0 && max !== undefined && Number.isSafeInteger(max + 1)) {
    min = max + 1;
    max = undefined;
    negative = false;
  }
  const filters = { ...h, min, max, scope: h.projectId ? h.scope ?? "tree" : undefined };
  const entries = Object.entries(filters).filter(([, v]) => v !== undefined)
    .map(([k, v]) => [k, Array.isArray(v) ? unique(v) : v]).sort(([a], [b]) => String(a).localeCompare(String(b)));
  return JSON.stringify(["history", negative, entries]);
}

function term(c: Condition, negative = false): Term {
  if ("not" in c) return term(c.not, !negative);
  if ("history" in c) return history(c.history, negative);
  if ("field" in c) return JSON.stringify([c.field, negative, c.value]);
  if ("and" in c && c.sameProject) {
    return JSON.stringify(["sameProject", negative, combine("and", c.and.map(child => term(child)))]);
  }
  const children = "and" in c ? c.and : c.or;
  return combine(("and" in c) !== negative ? "and" : "or", children.map(child => term(child, negative)));
}

// Diagnostic only. Match the list semantics of selectCandidates. Retain
// every extra restriction even if today's catalogue makes it redundant.
function normalized(query: Query) {
  const rest = { ...query, condition: null, includeExternal: true, excludeTalentIds: [] };
  const terms: Term[] = query.condition ? [term(query.condition)] : [];
  for (const field of ["skillIds", "audienceSegmentIds", "platforms", "talentTypes", "divisionIds", "genreIds",
    "roles", "energyLevels", "communicationStyles"] as const) {
    if (!query[field].length) continue;
    terms.push(combine(field === "skillIds" ? "and" : "or", query[field].map(value => term({ field, value }))));
    rest[field] = [];
  }
  if (!query.includeExternal) terms.push(term({ field: "external", value: "no" }));
  for (const value of query.excludeTalentIds) terms.push(term({ field: "talentId", value }, true));
  return { rest, filter: combine("and", terms) };
}

export function sameFactFilters(a: Query, b: Query) {
  return a.intent === "facts" && b.intent === "facts" && isDeepStrictEqual(normalized(a), normalized(b));
}
