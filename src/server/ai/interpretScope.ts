import type { ActiveData } from "../../shared/activeData";
import type { InterpretAnswer } from "../../shared/api";
import { fillQueryDefaults, type Query, type QueryInput } from "../../shared/query";
import { hasWords, plain } from "./interpretEvidence";

export const pausedQuery = (question: string) => fillQueryDefaults({ unverified: [question] });
type Reason = "past_projects" | "one_talent";

export function refusal(question: string, reason?: Reason): InterpretAnswer {
  return { query: pausedQuery(question), warnings: [{ code: "out_of_scope", params: reason ? { reason } : {} }] };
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
  const named = data.talents.filter((t) => {
    const name = plain(t.name).replace(/ \(.+\)$/, "");
    return hasWords(text, name) || (name.endsWith("a") && hasWords(text, name.slice(0, -1) + "ei"));
  });
  const retained = previous?.anchorType === "talent" && previous.anchorId === query.anchorId && !named.length;
  if (!retained && !named.some((t) => t.id === query.anchorId)) return refusal(question, "one_talent");
  if (named.length > 1 && /\b(?:impreuna|together|si|and)\b/.test(text) &&
      !(query.condition && "history" in query.condition) && !query.excludeTalentIds.length) return refusal(question, "one_talent");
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
