import type { ActiveData } from "../../shared/activeData";
import { querySchema, type Query } from "../../shared/query";
import { plain } from "./interpretEvidence";
import { namedTalents } from "./interpretNames";
import { refusal } from "./interpretScope";

// Only consume complete follow-ups. A genre, type or historical exclusion
// belongs to Interpret. An incomplete list of names requires clarification.
export function excludeFromSearch(question: string, data: ActiveData, current: Query) {
  if (current.projectFacts || current.resultType === "projects" || current.resultType === "ideas") return;
  const text = plain(question).replace(/[.!?]+$/, "").trim()
    .replace(/^(?:dintre (?:ei|ele)|among them|of those|of them),? /, "");
  const clause = /^(?:fara|exceptand|exclude(?:-i)?|mai putin|excluding|without|except(?: for)?) (.+)$/.exec(text);
  if (!clause) return;
  const parts = clause[1].split(/\s*,\s*(?:(?:si|and) )?| (?:si|and|&) /);
  const excluded = new Set(current.excludeTalentIds);
  let includeExternal = current.includeExternal;
  let handled = false, missing = false;
  for (const part of parts) {
    if (/^(?:externi|externals|external (?:people|talents))$/.test(part)) {
      includeExternal = false;
      handled = true;
      continue;
    }
    const names = namedTalents(part.replace(/^pe /, ""), data);
    if (names.length !== 1) {
      missing = true;
      continue;
    }
    excluded.add(names[0].id);
    handled = true;
  }
  if (!handled) return;
  const parsed = querySchema.safeParse({ ...current, includeExternal, excludeTalentIds: [...excluded] });
  if (missing || !parsed.success) return refusal(question, "clarify");
  return { query: parsed.data, warnings: [] };
}
