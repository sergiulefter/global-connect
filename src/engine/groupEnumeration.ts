import type { Query } from "../shared/query";
import type { PairScore, PairTable } from "./pairs";
import { sorted } from "./sets";

// A negative rule is final for a pair. A positive rule can still be met
// by either of the other pairs. Record the positive rules as independent
// bits so different pairs can supply different credits in the same trio.
function pairRules(query: Query) {
  const required = query.pairHistory?.filter((r) => r.mode === "worked_before") ?? [];
  const forbidden = query.pairHistory?.filter((r) => r.mode === "never_worked") ?? [];
  const all = (1 << required.length) - 1;
  const mask = (pair: PairScore) => {
    if (pair.outsidePeriod || pair.restricted || (query.differentDivisions && pair.sameDivision) ||
        (query.collaboration === "never_worked" && pair.workedTogether) ||
        forbidden.some((r) => pair.history?.[r.kind])) return -1;
    let bits = 0;
    for (let i = 0; i < required.length; i++) {
      if (pair.history?.[required[i].kind]) bits |= 1 << i;
    }
    return bits | (query.collaboration === "worked_before" && pair.workedTogether ? all + 1 : 0);
  };
  return { mask, needed: query.collaboration === "worked_before" ? 2 * all + 1 : all };
}

export function enumerateGroups(
  ids: readonly string[], query: Query, table: PairTable,
  visit: (members: string[], pairs: PairScore[]) => void,
) {
  const { mask, needed } = pairRules(query);
  const fixed = query.anchorType === "talent" ? query.anchorId : null;
  if (fixed) {
    // Stream one or two partners. Never materialize the quadratic list
    // of combinations, and evaluate the Anchor edge only once per Talent.
    const options = ids.map((id) => ({ id, bits: mask(table(fixed, id)) })).filter((o) => o.bits >= 0);
    for (let i = 0; i < options.length; i++) {
      const first = options[i];
      if (query.groupSize === 2) {
        if (first.bits === needed) visit(sorted([fixed, first.id]), [table(fixed, first.id)]);
        continue;
      }
      for (let j = i + 1; j < options.length; j++) {
        const second = options[j];
        const bits = mask(table(first.id, second.id));
        if ((bits | first.bits | second.bits) !== needed) continue;
        const [a, b, c] = sorted([fixed, first.id, second.id]);
        visit([a, b, c], [table(a, b), table(a, c), table(b, c)]);
      }
    }
    return;
  }
  if (ids.length < query.groupSize) return;
  const pairs = ids.map((b, j) => ids.slice(0, j).map((a) => table(a, b)));
  const masks = pairs.map((row) => row.map(mask));
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const ab = masks[j][i];
      if (ab < 0) continue;
      if (query.groupSize === 2) {
        if (ab === needed) visit([ids[i], ids[j]], [pairs[j][i]]);
        continue;
      }
      for (let k = j + 1; k < ids.length; k++) {
        // A forbidden pair contributes -1, which remains negative under OR.
        if ((ab | masks[k][i] | masks[k][j]) !== needed) continue;
        visit([ids[i], ids[j], ids[k]], [pairs[j][i], pairs[k][i], pairs[k][j]]);
      }
    }
  }
}
