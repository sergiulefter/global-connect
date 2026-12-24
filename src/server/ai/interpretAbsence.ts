import type { ActiveData } from "../../shared/activeData";
import { leaves, type Condition } from "../../shared/condition";
import type { QueryInput } from "../../shared/query";
import { EXTERNAL_DIVISION_ID } from "../../shared/records";
import { plain, wordPattern } from "./interpretEvidence";

// Bind a negative phrase to the named Project. A negative in another
// clause (or a legitimate NOT of zero for a positive question) is unrelated.
function absence(text: string, title: string) {
  const parts = text.split(wordPattern(title));
  if (parts.length !== 2) return;
  const before = parts[0].trimEnd();
  const after = parts[1].trimStart();
  const programme = /\b(?:program(?:me)?s?|shows?|programe(?:le)?|program|subproiectele|emisiunile)(?: de la| din)?$/;
  if (/\b(?:exclude|excluding|except|exclude-i|mai putin|exceptand)\b[^,;]*$/.test(before)) return;
  const noun = /\b(?:no|zero|without)(?: any)?(?: recorded| documented)?$/.test(before);
  const prefix = before.replace(programme, "").trimEnd();
  const verb = /\b(?:never (?:appeared|participated|been)|(?:has not|hasn't|have not|haven't|did not|didn't|does not|doesn't) (?:appear(?:ed)?|participat(?:ed|e))|nu (?:apare|apar)|(?:nu au?|n-au?) (?:mai )?(?:aparut|participat|fost))(?: niciodata)? (?:in|on|at|la)(?: (?:any|the|niciun|niciunul din))?$/.test(prefix);
  const ro = /\b(?:fara|nu (?:are|au)|n-are) (?:nicio |nici o )?(?:aparitie|aparitii|participare|participari) (?:in|la)$/.test(prefix);
  const child = /^(?:programmes?|programs?|shows?|subprojects?)\b/.test(after);
  if (noun && /^(?:(?:programmes?|programs?|shows?|subprojects?) )?(?:appearances?|credits?)\b/.test(after)) return child ? "descendants" : "project";
  if (verb || ro) return child || programme.test(before) ? "descendants" : "project";
}

// Normalize just one unambiguous predicate. Never pull a NOT through
// an AND or OR, or conflate two windows on the same Project.
export function projectAbsence(text: string, fields: QueryInput, data: ActiveData, refining: boolean) {
  if (!fields.condition || fields.projectFacts || fields.groupConditions?.length || fields.positions?.length) return;
  const histories = leaves(fields.condition).flatMap(c => "history" in c ? [c.history] : []);
  for (const h of histories) {
    if (!h.projectId || histories.filter(other => other.projectId === h.projectId).length !== 1) continue;
    const project = data.projects.find(p => p.id === h.projectId);
    if (!project || h.types?.includes("brand_campaign")) continue;
    const target = absence(text, plain(project.title));
    if (!target || (h.min ?? 0) > 1 || (h.max ?? 0) > 0) continue;
    let corrected = false;
    function correct(node: Condition): Condition {
      if ("and" in node) return { ...node, and: node.and.map(correct) };
      if ("or" in node) return { or: node.or.map(correct) };
      let leaf: Condition = node;
      while ("not" in leaf) leaf = leaf.not;
      if (!("history" in leaf) || leaf.history !== h) return node;
      corrected = true;
      delete h.min;
      h.max = 0;
      if (target === "descendants") h.scope = "descendants";
      return leaf;
    }
    fields.condition = correct(fields.condition);
    // A named internal division already excludes external Talents. Avoid
    // carrying an unrequested global exclusion into a later division change.
    if (corrected && !refining && fields.intent === "facts" && fields.includeExternal === false && fields.divisionIds?.length &&
        !fields.divisionIds.includes(EXTERNAL_DIVISION_ID) && !/\b(?:casa|grup|intern\w*|extern\w*|group|internal|our|ai nostri|in-house)\b/.test(text)) {
      delete fields.includeExternal;
    }
  }
}
