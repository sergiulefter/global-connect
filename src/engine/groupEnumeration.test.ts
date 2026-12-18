import { expect, it } from "vitest";
import { fillQueryDefaults, type Query, type PairHistory } from "../shared/query";
import { combinations, pairsOf } from "./groups";
import { acceptsPairs } from "./pairHistory";
import { enumerateGroups } from "./groupEnumeration";
import type { PairScore } from "./pairs";

/** Step 3, the four drop rules. */
function kept(pairs: readonly PairScore[], query: Query): boolean {
  if (pairs.some((pair) => pair.restricted)) return false;
  if (query.pairHistory && !acceptsPairs(pairs, query.pairHistory)) return false;
  const worked = pairs.some((pair) => pair.workedTogether);
  if (query.collaboration === "never_worked" && worked) return false;
  if (query.collaboration === "worked_before" && !worked) return false;
  if (query.differentDivisions && pairs.some((pair) => pair.sameDivision)) return false;
  return true;
}

const ids = ["a", "b", "c", "d", "e", "f", "g"];
function table(a: string, b: string) {
  const key = [a, b].sort().join("");
  return { restricted: key === "ab", workedTogether: ["bc", "ce", "df"].includes(key),
    sameDivision: key === "ef", history: {
      performance: key === "bc" ? "song" : undefined, podcast: key === "ce" ? "talk" : undefined,
    } } as PairScore;
}

it("prunes exactly the forbidden combinations for each Anchor, size and mix of rules", () => {
  const rules: PairHistory = [{ kind: "performance", mode: "worked_before" }, { kind: "podcast", mode: "worked_before" }];
  for (const anchorId of [null, "b", "e"]) for (const groupSize of [2, 3] as const) {
    for (const collaboration of ["worked_before", "never_worked", "any"] as const) {
      for (const pairHistory of [undefined, rules, [rules[0], { kind: "podcast", mode: "never_worked" }]] as (PairHistory | undefined)[]) {
        const q = fillQueryDefaults({ anchorId, anchorType: anchorId ? "talent" : null, resultType: "groups", differentDivisions: true,
          groupSize, collaboration, pairHistory });
        const seen: string[][] = [];
        enumerateGroups(ids.filter((id) => id !== anchorId), q, table, (members) => seen.push(members));
        const expected = combinations(ids, groupSize).filter((members) => (!anchorId || members.includes(anchorId)) &&
          kept(pairsOf(members).map(([a, b]) => table(a, b)), q));
        expect(seen).toEqual(expected);
      }
    }
  }
});
