import type { ActiveData } from "../../shared/activeData";
import { leaves, type Condition, type HistoryFilter } from "../../shared/condition";
import { filmCastRoles } from "../../shared/enums";
import type { Query, QueryInput } from "../../shared/query";
import { words } from "./interpretSeries";

const filmSkill = "skl_film_cast";
const acting = "skl_acting";
const cast = (): HistoryFilter => ({ types: ["film"], roles: [...filmCastRoles] });

// Only a complete, unqualified question can be recovered without any
// model fields. An invented “actor” Role fails validation before filmCriteria.
export function filmCastLookup(question: string) {
  if (/^(?:who (?:has )?(?:acted|appeared) in (?:films|movies)|cine a (?:jucat|aparut) in filme)$/.test(words(question))) {
    return { history: cast() };
  }
}

function filmAppearance(text: string) {
  return /\b(?:aparut|apare|apar|jucat|appear(?:ed|s)?|acted|starred) (?:in|intr-un) (?:(?:cel putin|cel mult|at least|at most|exactly|exact|minimum|maximum) )?(?:(?:\d+|un|a|the|one|two|three|four|five|doua|trei|patru|cinci) (?:de )?)?(?:films?|filme(?:le)?|movies?)\b/.test(text);
}

function actingExperience(text: string) {
  return /\b(?:experienta (?:in|de) (?:actorie|distributia (?:unui film|filmelor))|(?:film cast|acting) experience|experience (?:in |with )?(?:film )?acting)\b/.test(text) &&
    !/\b(?:voice|voce|skill|competenta|profil|profile)\b/.test(text);
}

// Transform only the requested criterion. A profile Skill inside OR or NOT
// must stay in the same branch when replaced by evidence of an appearance.
export function filmCriteria(text: string, fields: QueryInput, data: ActiveData) {
  const appearance = filmAppearance(text);
  const experience = !appearance && fields.intent !== "facts" && fields.resultType === "people" && actingExperience(text);
  if (!appearance && !experience) return;
  const specific = /\b(?:film acting|film cast|acting in films|actorie de film|actorie in filme|distributia)\b/.test(text);
  const eligible = [filmSkill, ...(!specific ? [acting] : [])].filter((id) => data.skills.some((s) => s.id === id));
  function criterion(): Condition {
    const credit: Condition = { history: cast() };
    if (!experience || !eligible.length) return credit;
    return { or: [...eligible.map((value): Condition => ({ field: "skillIds", value })), credit] };
  }
  const tag = (id: string) => id === filmSkill || id === acting;
  const narrow = /\b(?:lead|featured|guest|principal\w*|invitat\w*)\b/.test(text);
  const crew = /\b(?:director\w*|producator\w*|producer\w*|regiz\w*|directed|produced)\b/.test(text);
  function transform(c: Condition): Condition {
    if ("and" in c) return { ...c, and: c.and.map(transform) };
    if ("or" in c) return { or: c.or.map(transform) };
    if ("not" in c) return { not: transform(c.not) };
    if ("field" in c) return c.field === "skillIds" && tag(c.value) ? criterion() : c;
    const h = c.history;
    if (h.types?.length !== 1 || h.types[0] !== "film") return c;
    if (crew && h.roles?.every((r) => r === "director" || r === "producer")) return c;
    if (h.min === 1 && h.max === undefined) delete h.min;
    if (experience && !narrow && Object.keys(h).every((key) => key === "types" || key === "roles")) return criterion();
    if (!h.roles || !narrow) h.roles = [...filmCastRoles];
    return c;
  }
  if (fields.condition) fields.condition = transform(fields.condition);
  const listed = fields.skillIds?.some(tag);
  if (listed) fields.skillIds = fields.skillIds?.filter((id) => !tag(id));
  const hasFilm = fields.condition && leaves(fields.condition).some((c) => "history" in c && c.history.types?.includes("film"));
  if (listed || (experience && !hasFilm)) {
    const c = criterion();
    fields.condition = fields.condition ? { and: [fields.condition, c] } : c;
  }
}

// Reject a dropped predicate or an inverted absence even if the remaining
// filters happen to return the same people in this Dataset.
export function filmProblem(text: string, query: Query) {
  if (!filmAppearance(text) || query.resultType !== "people") return;
  const negative = /\b(?:(?:nu au?|n-au?|never|not|hasn't|haven't) (?:mai )?(?:aparut|jucat|appeared|acted|starred))\b/.test(text);
  const optional = /\b(?:sau|or|exclude|excluding|without|fara|at most|cel mult|maximum|exactly|exact)\b/.test(text);
  function supports(c: Condition, negated = false): boolean {
    if ("not" in c) return supports(c.not, !negated);
    if ("and" in c || "or" in c) {
      const parts = "and" in c ? c.and : c.or;
      const check = (part: Condition) => supports(part, negated);
      return optional || ("and" in c) !== negated ? parts.some(check) : parts.every(check);
    }
    if (!("history" in c)) return false;
    const h = c.history;
    if (h.types?.length !== 1 || h.types[0] !== "film" || !h.roles?.every((role) => filmCastRoles.includes(role))) return false;
    if (optional) return true;
    const min = h.min ?? (h.max === undefined ? 1 : 0);
    if (negative) return negated ? min === 1 && h.max === undefined : h.max === 0;
    return negated ? h.max === 0 : min > 0;
  }
  if (!query.condition || !supports(query.condition)) {
    return "history: preserve the requested film appearance or absence using film cast roles (lead, featured, guest)";
  }
}

// A list of films for a named Talent uses projectFacts, not the history
// condition used to find people. Keep the scope on date-only refinements.
export function filmFactScope(text: string, fields: QueryInput, previous?: Query) {
  const request = fields.projectFacts;
  if (!request) return;
  const namedFormat = /\b(?:films?|filme(?:le)?|movies?|pelicule)\b/.test(text);
  const anyRole = /\b(?:any role|all roles|any capacity|orice rol|toate rolurile|indiferent de rol)\b/.test(text);
  const work = /\b(?:work(?:ed)? on|a lucrat|au lucrat)\b/.test(text);
  const acting = /\b(?:jucat|joaca|aparut|apare|apar|distributi[ae]|ca actor\w*|act(?:ed|s)? in|appear(?:ed|s)? in|star(?:red|s)? in|as (?:an )?act(?:or|ress)|cast)\b/.test(text);
  const prior = previous?.projectFacts;
  const same = prior?.kind === "films" && prior.talentId === request.talentId && prior.withTalentId === request.withTalentId;
  const dateEdit = same && !namedFormat && !/\b(?:projects?|proiecte\w*)\b/.test(text) && (request.from || request.to);
  if (request.kind === "projects" && ((namedFormat && (acting || anyRole || work)) || dateEdit)) {
    request.kind = "films";
  }
  if (request.kind !== "films") return;
  if (anyRole || (work && !acting)) delete request.castOnly;
  else if (acting || (same && prior.castOnly)) request.castOnly = true;
}
