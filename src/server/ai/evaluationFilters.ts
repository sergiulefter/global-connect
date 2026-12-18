import { isDeepStrictEqual } from "node:util";
import type { Condition } from "../../shared/condition";
import type { Query } from "../../shared/query";

// A diagnostic only. Convert the Engine's list filters to the equivalent
// factual predicates. Keep OR groups, negations and history intact. Equal
// names today are never evidence that two predicates are equivalent.
function normalized(query: Query) {
  const rest = { ...query, condition: null };
  const clauses: Condition[] = [];
  function add(condition: Condition) {
    if ("and" in condition) condition.and.forEach(add);
    else clauses.push(condition);
  }
  if (query.condition) add(query.condition);
  for (const field of ["skillIds", "audienceSegmentIds", "platforms", "talentTypes", "divisionIds", "genreIds"] as const) {
    const values = query[field];
    // Multiple non-Skill list values use OR. Leave that list untouched.
    if (!values.length || (values.length > 1 && field !== "skillIds")) continue;
    for (const value of values) add({ field, value });
    rest[field] = [];
  }
  if (!query.includeExternal) {
    add({ field: "external", value: "no" });
    rest.includeExternal = true;
  }
  return { rest, clauses: clauses.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))) };
}

export function sameFactFilters(a: Query, b: Query) {
  return a.intent === "facts" && b.intent === "facts" && isDeepStrictEqual(normalized(a), normalized(b));
}
