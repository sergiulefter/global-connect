import type { Condition } from "../shared/condition";
import type { PositionIssue } from "../shared/opportunity";
import { openPlaces, type Query } from "../shared/query";
import { evaluate } from "./conditions";
import type { DataIndex } from "./indexData";

/** Only eligible Candidates can fill an opening. The Talent Anchor and
 * the existing Project team have already been removed from this list. */
export function positionPools(ids: readonly string[], query: Query, index: DataIndex) {
  if (query.roleSlots.length) {
    return query.roleSlots.map((role) => new Set(ids.filter((id) => index.rolesOf(id).has(role))));
  }
  return query.positions.map((c) => new Set(ids.filter((id) => evaluate(id, c, index) === true)));
}

/** A flexible Talent may have to take the later position. Try every
 * assignment in stable member order, returning only the first valid one. */
export function assignPositions(ids: string[], pools: Set<string>[]) {
  const chosen: string[] = [];
  function visit(i: number): boolean {
    if (i === pools.length) return true;
    for (const id of ids) {
      if (!pools[i].has(id) || chosen.includes(id)) continue;
      chosen.push(id);
      if (visit(i + 1)) return true;
      chosen.pop();
    }
    return false;
  }
  return visit(0) ? chosen : null;
}

// A set of k positions needs at least k different Candidates between
// them. With up to three positions we can inspect all seven subsets.
function shortage(pools: Set<string>[]) {
  const indices = pools.map((_, i) => i);
  for (let size = 1; size <= pools.length; size++) {
    for (let mask = 1; mask < 1 << pools.length; mask++) {
      const subset = indices.filter((i) => mask & (1 << i));
      if (subset.length !== size) continue;
      const eligible = new Set(subset.flatMap((i) => [...pools[i]]));
      if (eligible.size < size) return subset;
    }
  }
  return [];
}

function suggest(ids: readonly string[], positions: Condition[], index: DataIndex, pools: Set<string>[], blocked: number[]) {
  const already = new Set(blocked.flatMap((i) => [...pools[i]]));
  for (const position of blocked) {
    const node = positions[position];
    if (!node || !("and" in node)) continue;
    // Prefer the most recently added filter when several would help.
    for (let criterion = node.and.length - 1; criterion >= 0; criterion--) {
      const other = node.and.filter((_, i) => i !== criterion);
      if (ids.some((id) => !already.has(id) && other.every((c) => evaluate(id, c, index) === true))) {
        return { position, criterion };
      }
    }
  }
}

/** Only called after an empty search. Counts describe the pool before
 * pair restrictions and group rules, never a promise of availability. */
export function explainPositions(ids: readonly string[], query: Query, index: DataIndex): { positionIssue?: PositionIssue } {
  const pools = positionPools(ids, query, index);
  if (!pools.length) return {};
  const counts = pools.map((p) => p.size);
  const empty = counts.flatMap((count, i) => count === 0 ? [i] : []);
  const blocked = empty.length ? empty : shortage(pools);
  const reason = empty.length ? "empty" : blocked.length ? "overlap" :
    ids.length < openPlaces(query) ? "pool" : "combination";
  const suggestion = suggest(ids, query.positions, index, pools, blocked);
  return { positionIssue: { reason, counts, blocked, ...(suggestion && { suggestion }) } };
}
