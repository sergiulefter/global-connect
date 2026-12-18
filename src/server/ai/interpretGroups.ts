import { isDeepStrictEqual } from "node:util";
import { leaves, type Condition } from "../../shared/condition";
import { openPlaces, type Query, type QueryInput } from "../../shared/query";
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

const numbers: Record<string, number> = {
  zero: 0, "o persoana": 1, "un membru": 1, unul: 1, una: 1, one: 1, doi: 2, doua: 2, two: 2, trei: 3, three: 3,
};

// Only a member count in a casting question. “Two guests with at least
// one brand campaign” remains a history requirement for each Candidate.
const group = /\b(?:trio|duo|duet|pereche|pair|echipa|team|grupuri|groups|(?:doi|doua|trei|two|three|[23]) (?:[\w-]+ ){0,5}(?:invitati|persoane|oameni|guests|people|members|membri|singers|interpreti))\b/;
const quantifier = /\b(cel putin|minimum|at least|cel mult|maximum|at most|exact|exactly|doar|only) (o persoana|un membru|unul|una|one|doi|doua|two|trei|three|zero|[0-3])\b/g;
const implied = /\b(?:unul|una|one) (?:dintre (?:ei|ele|invitati) |of (?:them|the guests) |guest )?(?:sa|must|should|has to)\b/;
const member = /^(?:sa|din|dintre|trebuie|este|are|pe|cu|of|must|should|has|is|on|can|with|who|needs|may|person|members?|external|internal|externi?|interna?|guests? (?:must|should|can))\b/;

// Distinguish a pair of separately described people from a pair of
// credit counts. “One song and another video” does not describe people.
const profiles = /\b(?:un|o|a|an) (?:artista?|creator|creatoare|producator|producer|rapper|actor|actrita|actress|cantaret|cantareata|singer|host|guest|invitat|invitata|prezentator|comedian|comediant|influencer|dj|persoana|person)\b/g;

function distinctPeople(text: string) {
  if (/\b(?:unul|una|one)\b.*\b(?:celalalt|cealalta|altul|the other)\b/.test(text) ||
      (implied.test(text) && /\b(?:another|alta)\b/.test(text))) return true;
  const [first, second] = [...text.matchAll(profiles)];
  return !!second && /\b(?:and|si)\s*$/.test(text.slice(first.index, second.index)) &&
    !/\b(?:cel putin|cel mult|at least|at most|exactly|exact)\b/.test(text.slice(0, first.index));
}

function repeatedFilter(c: Condition, q: Query): boolean {
  if (isDeepStrictEqual(c, q.condition)) return true;
  if ("and" in c) return c.and.some((part) => repeatedFilter(part, q));
  if (!("field" in c) || c.field === "talentId" || c.field === "gender" || c.field === "external") return false;
  const values = q[c.field];
  return (c.field === "skillIds" || values.length === 1) && values.some((v) => v === c.value);
}

export function groupCountProblems(text: string, query: Query, previous?: Query): string[] {
  if (query.intent === "facts") return [];
  const distinct = distinctPeople(text);
  if (distinct && query.positions.length < 2 && query.roleSlots.length < 2) {
    return ["positions: write separate condition nodes for the two different new members in a group"];
  }
  const problems: string[] = [];
  if (previous?.positions.length && !query.unverified.length &&
      /\b(?:(?:prima|a doua|a treia) (?:persoana|pozitie)|(?:first|second|third) (?:person|position))\b/.test(text) &&
      /\b(?:also|add|too|in plus|si|adauga)\b/.test(text) && query.positions.length < previous.positions.length) {
    problems.push("positions: an additional criterion for one person must preserve all existing positions");
  }
  if (distinct && !previous && query.positions.some((c) => repeatedFilter(c, query)) &&
      !/\b(?:ambii|ambele|amandoi|fiecare|toti|both|each|all)\b/.test(text)) {
    problems.push("positions: remove duplicated position requirements from the common filters");
  }
  if (!group.test(text) && !previous?.groupConditions.length && !query.groupConditions.length &&
      previous?.resultType !== "groups" && previous?.resultType !== "ideas") return problems;

  const rules = [...query.groupConditions];
  function requireCount(operator: string, count: number) {
    const i = rules.findIndex((r) => r.operator === operator && r.count === count);
    if (i === -1) problems.push("groupConditions: use resultType groups and a member rule with operator " +
      operator + " and count " + count + ". Do not filter every member by that criterion.");
    else rules.splice(i, 1);
  }
  let explicit = false;
  for (const match of text.matchAll(quantifier)) {
    const tail = text.slice(match.index + match[0].length).trimStart();
    if (!member.test(tail) && !/^(?:unul|una)$/.test(match[2]) && tail && !/^[.?!]/.test(tail)) continue;
    if (distinct && /^(?:cel putin|minimum|at least)$/.test(match[1]) &&
        /^(?:one|unul|una)$/.test(match[2]) && /\b(?:and|si) (?:celalalt|cealalta|the other|altul)\b/.test(tail)) continue;
    explicit = true;
    const op = match[1];
    requireCount(/^(cel mult|maximum|at most)$/.test(op) ? "at_most" :
      /^(exact|exactly|doar|only)$/.test(op) ? "exactly" : "at_least", numbers[match[2]] ?? Number(match[2]));
  }
  if (!explicit && !distinct && implied.test(text)) requireCount("at_least", 1);

  for (const { condition, count, operator } of query.groupConditions) {
    if (count === openPlaces(query) && operator !== "at_most") continue;
    const repeated = "field" in condition && condition.field !== "gender" && condition.field !== "external" && condition.field !== "talentId" &&
      query[condition.field].some((value) => value === condition.value) && query[condition.field].length === 1;
    if (repeated || isDeepStrictEqual(condition, query.condition)) {
      problems.push("groupConditions: remove the duplicate counted criterion from the common filters");
    }
  }
  return problems;
}
