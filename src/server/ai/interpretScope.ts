import type { ActiveData } from "../../shared/activeData";
import type { InterpretAnswer } from "../../shared/api";
import { leaves } from "../../shared/condition";
import { fillQueryDefaults, type Query, type QueryInput } from "../../shared/query";
import { plain, wordPattern } from "./interpretEvidence";

export const pausedQuery = (question: string) => fillQueryDefaults({ unverified: [question] });
type Reason = "past_projects" | "one_talent";

export function refusal(question: string, reason?: Reason): InterpretAnswer {
  return { query: pausedQuery(question), warnings: [{ code: "out_of_scope", params: reason ? { reason } : {} }] };
}

function talentNames(name: string) {
  const full = plain(name);
  const alias = /^(.+?) \(([^()]+)\)$/.exec(full);
  return alias ? [full, alias[1], alias[2]] : [full];
}

// Consume longer names first so e.g. Andra Gogan doesn't also select Andra.
function mentionedTalents(text: string, data: ActiveData) {
  const names = data.talents.flatMap(({ id, name }) => talentNames(name)
    .flatMap((n) => n.endsWith("a") ? [n, n.slice(0, -1) + "ei"] : [n])
    .filter((n) => text.includes(n)).map((n) => ({ id, name: n })));
  const ids = new Set<string>();
  for (const { id, name } of names.sort((a, b) => b.name.length - a.name.length)) {
    text = text.replace(wordPattern(name), () => {
      ids.add(id);
      return " ";
    });
  }
  return ids;
}

// Only a complete, bare list can skip the model. Leave periods, filters
// and references to other collaborators to the full interpretation.
export function namedPlacement(question: string, data: ActiveData): InterpretAnswer | undefined {
  const text = plain(question).replace(/[?!.]+$/, "").trim();
  const subject = /^(?:(?:in|pe) ce proiecte? (?:s-ar potrivi|ar merge|ar putea intra)|unde s-ar potrivi|(?:which|what) projects? (?:would|could) suit) (.+)$/.exec(text)?.[1]
    ?? /^(?:where would|(?:which|what) projects? (?:could|can|would)) (.+?) (?:fit|join)(?: together)?$/.exec(text)?.[1];
  if (!subject) return;
  const parts = subject.replace(/ (?:impreuna|together)$/, "").split(/\s*,\s*(?:(?:si|and) )?| (?:si|and|&) /);
  if (parts.length < 2) return;
  const ids = parts.map((part) => {
    const found = data.talents.filter((t) => talentNames(t.name).includes(part));
    return found.length === 1 ? found[0].id : null;
  });
  if (ids.some((id) => !id)) {
    if (/\b(?:luna|anul|next|this|pentru|in|cu|fara|with|without|as|ca|for|care|who|from|din|buget|budget)\b|\d{4}/.test(subject)) return;
    return refusal(question, "one_talent");
  }
  const [anchorId, ...additionalTalentIds] = ids.filter((id) => id !== null);
  if (ids.length > 3 || new Set(ids).size !== ids.length) return refusal(question, "one_talent");
  return { query: fillQueryDefaults({ resultType: "projects", anchorType: "talent", anchorId, additionalTalentIds }), warnings: [] };
}

// These ask for titles or an individual history, not the Talents sharing credits.
function pastProjects(text: string) {
  const subject = /^(?:(?:in |la |pe )?(?:ce|care|cate) (?:sunt |au fost )?(?:proiect|emisiun|festival|serial|campani|film|pies)\w*|(?:which|what|how many) (?:projects?|shows?|series|campaigns?|films?|songs?|festivals?))\b/;
  const past = /\b(?:a (?:mai )?(?:aparut|participat|lucrat|jucat|facut|fost|cantat|avut)|has|was|did|have|worked on|appeared in)\b/;
  const list = /^(?:(?:arata-mi |vreau |da-mi )?(?:lista |istoricul )?proiecte(?:le|lor) (?:lui|in care)|(?:show me |list )(?:all )?(?:the )?projects? .+ (?:appeared in|worked on)|what (?:has|was|did) .+ (?:been in|appear(?:ed)? in|work(?:ed)? on))\b/;
  return list.test(text) || (subject.test(text) && past.test(text) && !/\b(?:could|can|would|should|ar putea)\b/.test(text));
}

/** Only unambiguous tasks skip the model. A casting budget remains valid. */
export function outsideScope(question: string) {
  const text = plain(question);
  if (pastProjects(text)) return refusal(question, "past_projects");
  if (/^(?:vreau|caut|as vrea|i want|find me) (?:un proiect (?:cu|pentru)|a project (?:with|for)) [\p{L} '’-]+[.?!]*$/u.test(text)) {
    return refusal(question, "one_talent");
  }
  const price = /\b(?:cat costa|cat cere|(?:cat|care) (?:e|este) (?:pretul|onorariul|tariful)|how much (?:does|would|is)|what(?:'s| is) (?:the )?price)\b/;
  const plan = /\b(?:(?:campaign|marketing) plan|plan (?:de |pentru o )?(?:campanie|marketing))\b/;
  const popularity = /\b(?:most popular|most followers|(?:cel|cea) mai popular[a]?|cei mai multi urmaritori)\b/;
  const conversation = /^(?:(?:salut|buna|hello|hi|hey)[!,.? ]*)?(?:ce (?:mai faci|poti (?:sa )?faci)|what can you do|how are you)?[!,.? ]*$/;
  if (price.test(text) || plan.test(text) || popularity.test(text) || (conversation.test(text) && /[a-z]/.test(text))) return refusal(question);
}

/** Check the subject and direction independently of a well-formed model answer. */
export function checkScope(question: string, query: Query, data: ActiveData, previous?: Query) {
  const text = plain(question);
  const placement = /^(?:in ce proiecte?|pe ce proiecte?|unde (?:s-ar potrivi|[io]l? putem (?:pune|distribui))|(?:which|what) projects? (?:could|can|would|should)|where (?:would|could) .+ fit)\b/;
  const idea = /\b(?:ce proiect nou|idee de (?:proiect|show) nou|new (?:project|show) idea|what new project)\b/;
  if ((placement.test(text) && !idea.test(text) && query.resultType !== "projects") ||
      (idea.test(text) && query.resultType !== "ideas")) return refusal(question, "one_talent");
  if (query.resultType !== "projects" && query.resultType !== "ideas") return;
  const named = mentionedTalents(text, data);
  const fixed = [query.anchorId, ...query.additionalTalentIds];
  const retained = previous?.anchorType === "talent" && previous.anchorId === query.anchorId;
  if (retained && previous.resultType === "projects" && query.resultType === "projects" &&
      previous.additionalTalentIds.some((id) => !fixed.includes(id))) return refusal(question, "one_talent");
  const prior = retained ? [previous.anchorId, ...previous.additionalTalentIds] : [];
  if (fixed.some((id) => !id || (!prior.includes(id) && !named.has(id)))) return refusal(question, "one_talent");
  const references = (query.condition ? leaves(query.condition) : []).flatMap((leaf) =>
    "history" in leaf && leaf.history.withTalentId ? [leaf.history.withTalentId] : []);
  if ([...named].some((id) => !fixed.includes(id) && !references.includes(id) && !query.excludeTalentIds.includes(id))) {
    return refusal(question, "one_talent");
  }
}

/** Normalize equivalent simple filters. Leave refinements and nested conditions intact. */
export function normalizeCasting(question: string, fields: QueryInput) {
  if (fields.intent === "facts") return;
  if (fields.resultType === "ideas" && fields.projectType &&
      !/\b(?:song|music video|video|series|show|podcast|episode|festival|concert|film|movie|campaign|piesa|melodie|videoclip|serial|serie|emisiune|spectacol|episod|campanie)\w*\b/.test(plain(question))) {
    delete fields.projectType;
  }
  const condition = fields.condition;
  if (condition && "field" in condition && condition.field !== "external" && condition.field !== "talentId"
      && !fields[condition.field]?.length) {
    Object.assign(fields, { [condition.field]: [condition.value] });
    delete fields.condition;
  }
  if (fields.limit && fields.limit === fields.groupSize) {
    const text = plain(question);
    const size = /\b(?:two|three|doi|doua|trei|2|3) (?:people|guests|singers|actors|persoane|oameni|invitati|interpreti|actori)\b/;
    const count = /\b(?:top|grupuri|variante|optiuni|rezultate|groups|variants|options|results|teams|trios|pairs)\b/;
    if (size.test(text) && !count.test(text)) delete fields.limit;
  }
}

/** A valid id can still name the wrong collaborator. Use the same longest-name
 * resolution as Project placement and allow references carried by refinements. */
export function historyIdentityProblems(question: string, query: Query, data: ActiveData, previous?: Query) {
  const subjects = (q: Query) => (q.condition ? leaves(q.condition) : []).flatMap((leaf) =>
    "history" in leaf ? leaf.history.withTalentId ?? [] : leaf.field === "talentId" ? leaf.value : []);
  const ids = subjects(query);
  const text = plain(question);
  const partnerQuestion = query.intent === "facts" && !query.unverified.length &&
    /^(?:cu cine a (?:cantat|lansat|colaborat|lucrat)|who (?:did|has) .+ (?:sing|sung|released?|collaborated?|work(?:ed)?) (?:.+? )?with)\b/.test(text);
  if (!ids.length && !partnerQuestion) return [];
  const named = mentionedTalents(text, data);
  if (partnerQuestion && named.size === 1) {
    const partners = query.condition && leaves(query.condition).some((leaf) =>
      "history" in leaf && leaf.history.withTalentId && named.has(leaf.history.withTalentId));
    if (!partners) return ["condition: keep the named Talent as the collaborator in history.withTalentId"];
  }
  const known = new Set(named);
  if (previous) {
    for (const id of subjects(previous)) known.add(id);
    if (previous.anchorType === "talent" && previous.anchorId) known.add(previous.anchorId);
    for (const id of previous.additionalTalentIds) known.add(id);
  }
  return ids.filter((id) => !known.has(id)).map((id) =>
    `condition: ${id} is not a named Talent in this question or its current search. Check the names and use the exact ids from the lists.`);
}
