import type { GroupCondition } from "../shared/condition";
import { evaluate } from "./conditions";
import type { DataIndex } from "./indexData";

/** A Talent may occur in thousands of triples. Evaluate each criterion once
 * per Talent, then only count the members of each proposed group. */
export function countedMembers(conditions: GroupCondition[], index: DataIndex, fixedId: string | null = null) {
  const rules = conditions.map(({ operator, count, condition }) => {
    const confirmed = new Set<string>();
    const unknown = new Set<string>();
    for (const id of index.talentIds) {
      if (id === fixedId) continue;
      const result = evaluate(id, condition, index);
      if (result === true) confirmed.add(id);
      if (result === null) unknown.add(id);
    }
    return { operator, count, confirmed, unknown };
  });

  function accepts(ids: string[]) {
    for (const { operator, count, confirmed, unknown } of rules) {
      let yes = 0, uncertain = 0;
      for (const id of ids) {
        if (confirmed.has(id)) yes++;
        else if (unknown.has(id)) uncertain++;
      }
      // Every possible value of an unknown must respect the requested bound.
      if (operator !== "at_most" && yes < count) return false;
      if (operator !== "at_least" && yes + uncertain > count) return false;
    }
    return true;
  }

  function evidence(ids: string[]) {
    return rules.map(({ confirmed, unknown }) => ({
      talentIds: ids.filter((id) => confirmed.has(id)),
      unknownIds: ids.filter((id) => unknown.has(id)),
    }));
  }

  return { accepts, evidence };
}
