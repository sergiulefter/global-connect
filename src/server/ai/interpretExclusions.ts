import type { ActiveData } from "../../shared/activeData";
import { plain } from "./interpretEvidence";
import type { Query } from "../../shared/query";
import { talentMentions } from "./interpretNames";

const start = /^(?:(?:among them|dintre ei|dintre ele),? )?(?:also |mai )?(?:fara|exclude|excluding|without|except|scoate|mai putin)(?: [lo])? (?:si )?/;

export function addsExclusions(question: string) {
  const text = plain(question).replace(/-/g, " ");
  return start.test(text) && !/\b(?:include|reinstate|again|inapoi|din nou|exclude only)\b/.test(text);
}

export function fixedParticipant(current: Query, id: string) {
  return (current.anchorType === "talent" && current.anchorId === id) || current.additionalTalentIds.includes(id);
}

// Recognize only a complete list edit. "Without having worked with
// Smiley" and "include INNA again" must go through normal refinement.
export function exclusionEdit(question: string, current: Query | undefined, data: ActiveData) {
  if (!current || current.projectFacts || current.unverified.length || !addsExclusions(question)) return;
  const { ids, rest } = talentMentions(question, data);
  if (!ids.size) return;
  const text = rest.replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "").trim();
  const list = text.replace(start, "");
  if (list === text || question.includes("|")) return;
  const items = list.split(/\s*(?:,|&|\bsi\b|\band\b)\s*/).filter(Boolean);
  if (!items.every(item => /^(?:(?:pe )?\||externi|externals)$/.test(item))) return;
  const fixed = [...ids].some(id => fixedParticipant(current, id));
  return { ids, fixed, internal: items.some(item => item === "externi" || item === "externals") };
}
