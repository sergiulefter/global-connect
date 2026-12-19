import { filmProblem } from "./interpretFilm";
import { hasAskedNumber, numberedEpisode } from "./interpretEpisodes";
import { isCompilation } from "../../shared/appearance";
import type { ActiveData } from "../../shared/activeData";
import type { InterpretResult } from "../../shared/api";
import { leaves, queryConditions, type Condition, type HistoryFilter } from "../../shared/condition";
import { fillQueryDefaults, type Query } from "../../shared/query";
import { hasWords, plain, wordPattern } from "./interpretEvidence";
import { mentionedTalents, refusal } from "./interpretScope";

export function titles(title: string, type: string) {
  const full = plain(title);
  if (type === "music_video" || type === "song") return [full, full.split(" · ").at(-1)!];
  if (type === "video_series") return [full, full.split(/ \(| cu | podcast$/)[0]];
  return [full];
}

/** Direct lookup only for one unambiguous title and a complete crew question. */
function crew(question: string, data: ActiveData): InterpretResult | undefined {
  const text = plain(question).replace(/[?.!]+$/, "");
  const title = /^(?:cine a regizat (.+?) si cine a produs (?:piesa|melodia)|who directed (.+?) and who produced (?:the song|the track))$/.exec(text);
  if (!title) return;
  const name = (title[1] ?? title[2]).replace(/^["„“]|["”]$/g, "");
  const candidates = data.projects.filter((p) => p.type === "music_video" && titles(p.title, p.type).includes(name));
  if (candidates.length !== 1) return refusal(question, "clarify");
  const projectId = candidates[0].id;
  if (!["director", "producer"].every((role) => data.projectTalents.some((r) => r.projectId === projectId && r.role === role))) {
    return refusal(question, "missing_credits");
  }
  return { query: fillQueryDefaults({ intent: "facts", condition: { history: { projectId, roles: ["director", "producer"] } } }), warnings: [] };
}

// Credits on a compilation or a common contact do not prove a direct encounter.
// Keep casting requests and searches for other people who worked with both.
function pairComparison(text: string, data: ActiveData) {
  if (/\b(?:ar putea|s-ar|could|would|should|might|will|propun\w*|recomand\w*|suggest)\b/.test(text)) return false;
  const encounter = /\b(?:s-au? (?:confruntat|infruntat)|adversar\w*|opponents?|faced|went up against|competed against)\b/.test(text) ||
    /\bdid\b.+\b(?:face|go up against|compete against)\b/.test(text);
  const sameEpisode = /\b(?:acelasi episod|same episode)\b/.test(text) &&
    /\b(?:au fost|au aparut|were|did|appeared)\b/.test(text);
  if (encounter && /\b(?:s-au? (?:confruntat|infruntat)|were|was|did|au fost|a fost|faced|went up against|competed against)\b/.test(text)) {
    return mentionedTalents(text, data).size > 0;
  }
  return sameEpisode && !/\b(?:cine|who|which guests)\b/.test(text) && mentionedTalents(text, data).size >= 2;
}

// Song production and video direction have separate credits. Neither
// establishes who produced a video, even when both works share a title.
function videoProduction(text: string) {
  if (!/\b(?:cine|who|care|which)\b/.test(text) || /\b(?:ar putea|could|would|should)\b/.test(text)) return false;
  if (/\b(?:produc(?:ator|tia)\w* (?:video|videoclipului|clipului)|(?:music )?video produc(?:er|tion))\b/.test(text)) return true;
  return /\b(?:a produs|producatorul|produced|producer of) (?:both |si )?(?:the )?(?:music )?(?:video(?:clipul)?|clipul)\b/.test(text) ||
    /\b(?:a produs|producatorul|produced|producer of)\b[^?.!]*?\b(?:si|and) (?:al |the |its )?(?:music )?(?:videoclipul(?:ui)?|clipul(?:ui)?|video)\b/.test(text);
}

/** Do not silently substitute a related search for a requirement with no
 * representation in the Query or the catalogue. Keep the prior list visible. */
export function unsupportedRequest(question: string, data: ActiveData) {
  const text = plain(question);
  if (/\b(?:pastreaza|schimba|inlocuieste|keep|replace|swap)\b.*\b(?:primul|prima|al doilea|a doua|first|second|third)\b/.test(text)) {
    return refusal(question, "selection");
  }
  if (/\b(?:a scris|a compus|co-wrote|write it|wrote (?:it|the (?:song|lyrics)))\b/.test(text) &&
      /\b(?:cantat|piesa|melodia|sing|song|lyrics|music)\b/.test(text)) {
    return refusal(question, "missing_credits");
  }
  if (pairComparison(text, data)) return refusal(question, "pair_history");
  if (videoProduction(text)) return refusal(question, "missing_credits");
  if (/\b(?:invitatul cui|who featured on whose|who was whose guest|(?:doar|numai) .{0,30}festivaluri|only .{0,30}festivals?)\b/.test(text) &&
      mentionedTalents(text, data).size >= 2) return refusal(question, "pair_history");
  if (/\b(?:este libera?|is .+ free|available)\b.*\b(?:alta companie|alt brand|another (?:airline|brand|company))\b/.test(text) ||
      /\b(?:incape in|fits?|within)\b.*(?:euro|€|eur|\$).*\b(?:disponibil\w*|available)\b/.test(text)) {
    return refusal(question, "feasibility");
  }
  return crew(question, data);
}

export function sameEpisodeLimit(question: string, query: Query, data: ActiveData) {
  const text = plain(question);
  if (!query.simultaneous || query.resultType !== "groups" || query.anchorType !== "project" || !/\b(?:acelasi episod|same episode)\b/.test(text)) return;
  const quantity = /\b(doi|trei|two|three|[23]) (?:invitati|guests)\b/.exec(text)?.[1];
  if (!quantity) return;
  const places = data.projectRoles.find((r) => r.projectId === query.anchorId && r.role === "guest");
  if (places && places.count < (["trei", "three", "3"].includes(quantity) ? 3 : 2)) return refusal(question, "capacity");
}

// Only compare mandatory clauses. Opposite alternatives inside OR can
// both be legitimate, and a negative history is its own valid criterion.
function contradiction(q: Query) {
  const positive = new Set<string>();
  const negative = new Set<string>();
  function visit(c: Condition) {
    if ("and" in c) c.and.forEach(visit);
    else if ("not" in c) negative.add(JSON.stringify(c.not));
    else positive.add(JSON.stringify(c));
  }
  if (q.condition) visit(q.condition);
  for (const value of q.skillIds) visit({ field: "skillIds", value });
  for (const value of q.excludeTalentIds) visit({ not: { field: "talentId", value } });
  if (!q.includeExternal) visit({ not: { field: "external", value: "yes" } });
  return [...positive].some((key) => negative.has(key));
}

function excludesTalent(condition: Condition, id: string, negated = false): boolean {
  if ("not" in condition) return excludesTalent(condition.not, id, !negated);
  if ("and" in condition || "or" in condition) {
    const children = "and" in condition ? condition.and : condition.or;
    return ("and" in condition) !== negated ? children.some((c) => excludesTalent(c, id, negated))
      : children.every((c) => excludesTalent(c, id, negated));
  }
  return negated && "field" in condition && condition.field === "talentId" && condition.value === id;
}

function excludesPartner(c: Condition, id: string, negated = false): boolean {
  if ("not" in c) return excludesPartner(c.not, id, !negated);
  if ("and" in c || "or" in c) {
    return ("and" in c ? c.and : c.or).some((part) => excludesPartner(part, id, negated));
  }
  if (!("history" in c) || c.history.withTalentId !== id) return false;
  const { min, max } = c.history;
  return negated ? (min ?? 1) === 1 && max === undefined : max === 0;
}

const counts: Record<string, number> = { un: 1, o: 1, one: 1, doi: 2, doua: 2, two: 2, trei: 3, three: 3, patru: 4, four: 4, cinci: 5, five: 5 };

/** Check explicit historical bounds independently from the generated JSON.
 * A request for three options or a future casting date is not a credit count. */
export function constraintProblems(question: string, q: Query, data: ActiveData, previous?: Query) {
  if (q.unverified.length) return [];
  const text = plain(question);
  const conditions = queryConditions(q).flatMap(leaves);
  // A fact request carries the same dates and Project as a history condition.
  const { from, to, projectId } = q.projectFacts ?? {};
  const histories: HistoryFilter[] = [...conditions.flatMap((c) => "history" in c ? [c.history] : []),
    ...(q.projectFacts ? [{ from, to, projectId }] : [])];
  const problems: string[] = [];
  // An explicitly fixed Talent takes a place outside the partner pools.
  // Placing that Talent in a position would let them satisfy other rules.
  const fixed = /\b(?:trio|duo|duet|pereche|pair) (?:cu|with) (.+)/.exec(text);
  if (fixed && q.intent === "rank" && (q.positions.length || q.groupConditions.length || q.roleSlots.length)) {
    const named = [...mentionedTalents(fixed[1], data)].find((id) => {
      const talent = data.talents.find((t) => t.id === id)!;
      return fixed[1].search(wordPattern(plain(talent.name))) === 0;
    });
    if (named && (q.anchorType !== "talent" || q.anchorId !== named)) {
      problems.push("anchorId: keep the named Talent as the fixed Anchor, separate from the new group members");
    }
  }
  const film = filmProblem(text, q);
  if (film) problems.push(film);
  if (contradiction(q)) problems.push("condition: the same requirement is both mandatory and excluded");
  if (q.intent !== "facts" && /^(?:cu cine a (?:cantat|lansat|lucrat|colaborat)|cine a (?:aparut|cantat|avut|participat|lucrat|colaborat)|who (?:has (?:appeared|sung|worked|released)|appeared|sang|worked|released))\b/.test(text) &&
      !/\b(?:recomanda|caut|potrivit|recommend|would|could|should)\b/.test(text)) {
    problems.push("intent: use facts for documented past participation");
  }
  if (/\b(?:nu a (?:mai )?(?:colaborat|lucrat) cu|never (?:worked|collaborated) with|has not worked with)\b/.test(text)) {
    const named = mentionedTalents(text, data);
    if (named.size === 1 && !queryConditions(q).some((c) => excludesPartner(c, [...named][0]))) {
      problems.push("condition: require zero previous collaborations with the named Talent");
    }
  }
  const bounds = text.matchAll(/\b(cel putin|minimum|at least|cel mult|maximum|at most|exact|exactly) (\w+) (?:de )?(?:credite?|credits?|aparitii|appearances|participari|colaborari|collaborations|episoade|episodes|filme?|films|movies?)\b/g);
  for (const bound of bounds) {
    const n = counts[bound[2]] ?? Number(bound[2]);
    const exact = bound[1].startsWith("exact");
    const upper = /^(cel mult|maximum|at most)$/.test(bound[1]);
    const relevant = / (?:filme?|films|movies?)$/.test(bound[0]) ? histories.filter((h) => h.types?.includes("film")) : histories;
    if (Number.isSafeInteger(n) && !relevant.some((h) => exact ? h.min === n && h.max === n :
      upper ? h.max === n && !h.min : (h.min ?? 1) === n && h.max === undefined)) {
      problems.push(`history: preserve the requested project count "${bound[0]}" with the correct min and max`);
    }
  }
  const years = [...text.matchAll(/\b(dupa|after|inainte de|before) ((?:19|20)\d\d)\b/g)];
  if (q.intent === "facts" && years.length === 1) {
    const [, op, year] = years[0];
    const after = op === "dupa" || op === "after";
    const date = after ? `${Number(year) + 1}-01-01` : `${Number(year) - 1}-12-31`;
    if (!histories.some((h) => (after ? h.from : h.to) === date)) problems.push(`history: use ${after ? "from" : "to"} ${date}`);
  }
  const refs = (kind: "brand" | "project") => [
    ...(q.anchorType === kind && q.anchorId ? [q.anchorId] : []),
    ...histories.flatMap((h) => (kind === "brand" ? h.brandId : h.projectId) ?? []),
  ];
  for (const kind of ["brand", "project"] as const) {
    const ids = refs(kind);
    if (kind === "project") {
      const episode = numberedEpisode(question, data);
      if (episode) {
        if (!ids.includes(episode.id)) problems.push(`project: use the numbered episode ${episode.id}`);
        continue;
      }
      // The number is in the question but its series was not resolved: the model may, never with another number.
      if (episode === null && ids.length && !ids.some((id) => hasAskedNumber(question, data.projects.find((p) => p.id === id)))) {
        problems.push("project: use the id of the episode with the requested number, or copy the words into unverified");
        continue;
      }
    }
    if (!ids.length) continue;
    const matches = kind === "brand"
      ? data.brands.filter((b) => hasWords(text, plain(b.name)))
      : data.projects.filter((p) => titles(p.title, p.type).some((t) => t.length >= 4 && text.includes(t) && hasWords(text, t)));
    // "Best Of" is its own Project under the named series.
    const bestOf = kind === "project" && matches.length === 1 &&
      data.projects.some((p) => ids.includes(p.id) && p.parentId === matches[0].id && isCompilation(p));
    if (matches.length === 1 && !ids.includes(matches[0].id) && !bestOf) {
      problems.push(`${kind}: use the explicitly named ${kind} ${matches[0].id}`);
    }
  }
  if (!previous && q.anchorType === "talent" && q.anchorId && !["ideas", "projects"].includes(q.resultType)) {
    const named = mentionedTalents(text, data);
    if (named.size === 1 && !named.has(q.anchorId) && !q.excludeTalentIds.length && !histories.length) {
      problems.push("anchorId: use the named Talent");
    }
  }
  // Restrict exclusions to standalone, named Talents. "Without having
  // worked with X" is a history filter instead.
  for (const match of text.matchAll(/\b(?:fara|exclude|excluding|except|without|mai putin) (?:pe )?/g)) {
    const rest = text.slice(match.index + match[0].length);
    const ids = mentionedTalents(rest, data);
    for (const id of ids) {
      const t = data.talents.find((row) => row.id === id)!;
      const local = q.positions.some((position) => excludesTalent(position, id));
      if (rest.search(wordPattern(plain(t.name))) === 0 && !local && !q.excludeTalentIds.includes(id) &&
          !(q.condition && "not" in q.condition && "field" in q.condition.not &&
          q.condition.not.field === "talentId" && q.condition.not.value === id)) {
        problems.push(`excludeTalentIds: preserve the exclusion of ${id}`);
      }
    }
  }
  return problems;
}
