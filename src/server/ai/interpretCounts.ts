import type { ActiveData } from "../../shared/activeData";
import { leaves, type HistoryFilter } from "../../shared/condition";
import type { QueryInput } from "../../shared/query";
import { plain, wordPattern } from "./interpretEvidence";

export const counts: Record<string, number> = {
  zero: 0, un: 1, o: 1, one: 1, doi: 2, doua: 2, two: 2, trei: 3, three: 3,
  patru: 4, four: 4, cinci: 5, five: 5, sase: 6, six: 6, sapte: 7, seven: 7,
  opt: 8, eight: 8, noua: 9, nine: 9, zece: 10, ten: 10,
};

// A count belongs to a credit, not the number of people to recommend.
// Remove a resolved title only between a quantity and a programme noun.
function bounds(text: string, histories: HistoryFilter[], data: ActiveData) {
  for (const id of new Set(histories.map(h => h.projectId).filter(Boolean))) {
    const project = data.projects.find(p => p.id === id);
    if (!project) continue;
    const pattern = wordPattern(plain(project.title));
    text = text.replace(pattern, (title, offset) =>
      /^ (?:program(?:me)?s?|appearances?|episodes?)\b/.test(text.slice(offset + title.length)) ? "" : title);
  }
  const normalized = text.replace(/ +/g, " ")
    .replace(/\b(cel mult|cel putin|at least|at most|minimum|maximum) (?:un singur|o singura|a single|one single)\b/g, "$1 one")
    .replace(/\b(?:un singur|o singura|a single|one single)\b/g, "exactly one")
    .replace(/\b(?:only|just|numai|doar) (?:in )?(one|un|o|1)\b/g, "exactly one");
  const matches = normalized.matchAll(/\b(?:(?:minimum|cel putin|at least) (\w+) (?:si|and) )?(cel putin|minimum|at least|cel mult|maximum|at most|exact|exactly) (\w+) (?:de )?(credite?|credits?|aparitie|aparitii|appearances?|participare|participari|colaborare|colaborari|collaborations?|episoade|episod|episodes?|filme?|films?|movies?|program(?:me)?s?|programe)\b/g);
  return [...matches].flatMap(([phrase, minimum, operator, value, noun]) => {
    const n = counts[value] ?? Number(value);
    if (!Number.isSafeInteger(n)) return [];
    const relevant = /^(film|movie)/.test(noun) ? histories.filter(h => h.types?.includes("film")) : histories;
    const lower = minimum ? counts[minimum] ?? Number(minimum) : 0;
    const direct = /^(?:colaborar|collaboration)/.test(noun);
    return [{ phrase, n, relevant, lower, direct, exact: operator.startsWith("exact"), upper: /^(cel mult|maximum|at most)$/.test(operator) }];
  });
}

// A campaign refusal can hide a fully specified request for a Project
// count or a date. Only recover a whole question, never a partial filter.
export function simpleParticipation(text: string, data: ActiveData): HistoryFilter | undefined {
  const clean = text.replace(/[?.!]+$/, "").trim();
  const year = /^(?:who (?:participated|appeared) after|cine a (?:participat|aparut) dupa) ((?:19|20)\d\d)$/.exec(clean);
  if (year) return { from: String(Number(year[1]) + 1) + "-01-01" };
  const quantity = /^(?:who has|cine are) (.+ (?:appearances?|aparitii|aparitie|participari|participare|collaborations?|colaborari|colaborare))$/.exec(clean)?.[1];
  if (!quantity) return;
  return creditCount(quantity, data);
}

export function creditCount(quantity: string, data: ActiveData): HistoryFilter | undefined {
  const [count] = bounds(quantity, [], data);
  if (!count || count.phrase !== quantity) return;
  const filter: HistoryFilter = count.direct ? { link: "direct" } : {};
  if (count.exact || !count.upper) filter.min = count.n;
  else if (count.lower) filter.min = count.lower;
  if (count.exact || count.upper) filter.max = count.n;
  return filter;
}

// With a maximum alone the Engine includes zero. Fill the missing lower
// bound only when the question and the model identify one unique count.
export function exactCount(text: string, fields: QueryInput, data: ActiveData) {
  if (!fields.condition || fields.projectFacts || fields.groupConditions?.length || fields.positions?.length) return;
  const histories = leaves(fields.condition).flatMap(c => "history" in c ? [c.history] : []);
  if (histories.length !== 1) return;
  const requested = bounds(text, histories, data);
  if (requested.length !== 1) return;
  const [{ exact, n, direct, relevant: [h] }] = requested;
  if (!h) return;
  if (direct && !h.link) h.link = "direct";
  if (!exact) return;
  if ((h.max === n && !h.min) || (n === 1 && h.max === undefined && (h.min ?? 1) === 1)) {
    h.min = n;
    h.max = n;
  }
}

export function countProblems(text: string, histories: HistoryFilter[], data: ActiveData) {
  return bounds(text, histories, data).flatMap(({ phrase, n, relevant, lower, exact, upper, direct }) => {
    if (direct) relevant = relevant.filter(h => h.link === "direct");
    const matches = relevant.some(h => exact ? h.min === n && h.max === n :
      upper ? h.max === n && (h.min ?? 0) === lower : (h.min ?? 1) === n && h.max === undefined);
    return matches ? [] : ['history: preserve the requested project count "' + phrase + '" with the correct min and max'];
  });
}
