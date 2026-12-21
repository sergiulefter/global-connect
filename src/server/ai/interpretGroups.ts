import { leaves } from "../../shared/condition";
import type { QueryInput } from "../../shared/query";
import { EXTERNAL_DIVISION_ID } from "../../shared/records";
import { plain } from "./interpretEvidence";

/** Membership in the external division is required for External Talents,
 * but an internal Talent can belong to that division as well. */
export function countedStatus(question: string, fields: QueryInput) {
  if (!fields.groupConditions?.length && !fields.positions?.length) return;
  const text = plain(question);
  if (!/\b(?:extern|externa|externi|externe|external|externals)\b/.test(text) ||
      /\b(?:divizia|diviziei|division|colaboratori externi|external collaborators)\b/.test(text)) return;
  for (const condition of [...(fields.groupConditions ?? []).map((r) => r.condition), ...(fields.positions ?? [])]) {
    for (const leaf of leaves(condition)) {
      if ("field" in leaf && leaf.field === "divisionIds" && leaf.value === EXTERNAL_DIVISION_ID) {
        leaf.field = "external";
        leaf.value = "yes";
      }
    }
  }
}
