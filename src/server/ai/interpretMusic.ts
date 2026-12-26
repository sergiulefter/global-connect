import type { ActiveData } from "../../shared/activeData";
import type { Condition, HistoryFilter } from "../../shared/condition";
import type { Query, QueryInput } from "../../shared/query";
import { counts } from "./interpretCounts";
import { talentMentions } from "./interpretNames";
import { words } from "./interpretSeries";

// After a single joint performance lookup a date narrows that credit.
// Match the entire edit so "another song" and new partners remain independent.
export function datedPerformance(question: string, current?: Query) {
  const c = current?.condition;
  if (current?.intent !== "facts" || current.unverified.length || !c || !("history" in c)) return;
  const h = c.history;
  const vocal = (role: string) => role === "lead" || role === "featured";
  if (!h.withTalentId || !h.roles?.every(vocal) || !h.withRoles?.every(vocal) ||
      !h.types?.every(t => t === "song" || t === "music_video") || (h.min ?? (h.max === undefined ? 1 : 0)) < 1) return;
  const edit = /^(?:among (?:them|those) who (?:has )?released music|dintre (?:ei|ele) cu cine a (?:cantat|lansat)) (after|before|dupa|inainte de) ((?:19|20)\d\d)$/.exec(words(question));
  if (!edit) return;
  const year = Number(edit[2]);
  const date = edit[1] === "after" || edit[1] === "dupa" ? { from: year + 1 + "-01-01" } : { to: year - 1 + "-12-31" };
  return { history: { ...h, ...date } };
}

// The Talent after "for" is the Anchor, not a required co-performer.
// Only replace a self-contained release count, never an additional clause.
function releasedSongs(text: string, fields: QueryInput, data: ActiveData) {
  const match = /\b(?:artists?|singers?|artisti|interpreti|cantareti) (?:with|cu) (?:(?:at least|cel putin) )?(\w+) (?:songs|tracks|piese|melodii) (?:(?:already|deja) )?(?:released|lansate)$/.exec(text);
  if (!match) return;
  const min = counts[match[1]] ?? Number(match[1]);
  if (!Number.isSafeInteger(min) || min < 1) return;
  const { rest, ids } = talentMentions(text.slice(0, match.index), data);
  if (ids.size && (ids.size !== 1 || !fields.anchorId || !ids.has(fields.anchorId))) return;
  const brief = rest.replace(/\s+/g, " ").trim().replace(/^(?:for|pentru) \|\s*/, "");
  if (brief && !/^(?:find|suggest|recommend|cauta|gaseste|propune|recomanda)(?: mi)?$/.test(brief)) return;
  fields.talentTypes = ["singer"];
  fields.condition = { history: { types: ["song", "music_video"], roles: ["lead", "featured"], status: "finished", min } };
  delete fields.collaboration;
}

// A producer may be credited as lead. Remove only an implied profile
// requirement alongside a mandatory recording credit, never inside OR/NOT.
function leadCredit(text: string, fields: QueryInput) {
  const c = fields.condition;
  if (!c || fields.intent !== "facts" || !/^(?:who|cine)\b/.test(text) ||
      !/\b(?:artist principal|artista principala|lead artist)\b/.test(text) ||
      /\b(?:singers?|vocalists?|cantaret\w*|interpret[ai]?|vocalist\w*|profil\w*)\b/.test(text)) return;
  const parts = "and" in c ? c.and : [c];
  if (!parts.some(part => "history" in part && part.history.roles?.length === 1 &&
      part.history.roles[0] === "lead" && part.history.types?.every(t => t === "song" || t === "music_video") &&
      (part.history.min ?? (part.history.max === undefined ? 1 : 0)) > 0)) return;
  if (fields.talentTypes?.length === 1 && fields.talentTypes[0] === "singer") delete fields.talentTypes;
  if ("and" in c) {
    const and = parts.filter(part => !("field" in part && part.field === "talentTypes" && part.value === "singer"));
    fields.condition = and.length === 1 ? and[0] : { ...c, and };
  }
}

// "Artists who sang with X" identifies performers by credits, including
// Talents whose main occupation is different. "Singers" also asks for the profile.
export function performanceCriteria(question: string, fields: QueryInput, data: ActiveData) {
  if (fields.resultType && fields.resultType !== "people") return;
  const text = words(question);
  if (fields.intent !== "facts") releasedSongs(text, fields, data);
  else leadCredit(text, fields);
  if (!fields.condition || /\b(?:featured|featuring|lead|principal|principala|live)\b/.test(text)) return;
  const partner = /\b(?:(?:sang|sung|performed|cantat|interpretat) (?:deja )?(?:a |o )?(?:song|track|piesa|melodie)|sang|sung|cantat) (?:together |impreuna )?(?:with|cu) (.+)/.exec(text);
  if (!partner) return;
  const { ids, rest } = talentMentions(partner[1], data);
  if (ids.size !== 1 || !rest.trimStart().startsWith("|")) return;
  const [id] = ids;
  // Do not turn a separate production credit or an exclusion into another performance.
  function positiveMusic(c: Condition): HistoryFilter[] {
    if ("and" in c) return c.and.flatMap(positiveMusic);
    if ("or" in c) return c.or.flatMap(positiveMusic);
    if (!("history" in c)) return [];
    const h = c.history;
    return h.withTalentId === id && h.max !== 0 && h.types?.every(t => t === "song" || t === "music_video") ? [h] : [];
  }
  const credits = positiveMusic(fields.condition);
  if (credits.length !== 1) return;
  const [credit] = credits;
  credit.roles = ["lead", "featured"];
  credit.withRoles = ["lead", "featured"];
  if (fields.intent !== "facts") credit.status ??= "finished";
  if (/\b(?:artists?|artisti|cine|who)\b/.test(text) && !/\b(?:singers?|vocalists?|interpreti|cantareti)\b/.test(text) &&
      fields.talentTypes?.length === 1 && fields.talentTypes[0] === "singer") delete fields.talentTypes;
  // Only a mandatory shared credit with the Anchor implies this filter.
  if ("history" in fields.condition && fields.anchorId === id && fields.collaboration === "worked_before") {
    delete fields.collaboration;
  }
}
