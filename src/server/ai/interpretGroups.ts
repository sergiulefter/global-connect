import { isDeepStrictEqual } from "node:util";
import { leaves } from "../../shared/condition";
import type { Query, QueryInput } from "../../shared/query";
import { EXTERNAL_DIVISION_ID } from "../../shared/records";
import { plain } from "./interpretEvidence";

/** Membership in the external division is required for External Talents,
 * but an internal Talent can belong to that division as well. */
export function countedStatus(question: string, fields: QueryInput) {
  if (!fields.groupConditions?.length) return;
  const text = plain(question);
  if (!/\b(?:extern|externa|externi|externe|external|externals)\b/.test(text) ||
      /\b(?:divizia|diviziei|division|colaboratori externi|external collaborators)\b/.test(text)) return;
  for (const { condition } of fields.groupConditions) {
    for (const leaf of leaves(condition)) {
      if ("field" in leaf && leaf.field === "divisionIds" && leaf.value === EXTERNAL_DIVISION_ID) {
        leaf.field = "external";
        leaf.value = "yes";
      }
    }
  }
}

const numbers: Record<string, number> = {
  zero: 0, unul: 1, una: 1, one: 1, doi: 2, doua: 2, two: 2, trei: 3, three: 3,
};

// Only a member count in a casting question. “Two guests with at least
// one brand campaign” remains a history requirement for each Candidate.
const group = /\b(?:trio|duo|duet|pereche|pair|echipa|team|grupuri|groups|(?:doi|doua|trei|two|three|[23]) (?:[\w-]+ ){0,5}(?:invitati|persoane|oameni|guests|people|members|membri|singers|interpreti))\b/;
const quantifier = /\b(cel putin|minimum|at least|cel mult|maximum|at most|exact|exactly|doar|only) (unul|una|one|doi|doua|two|trei|three|zero|[0-3])\b/g;
const implied = /\b(?:unul|una|one) (?:dintre (?:ei|ele|invitati) |of (?:them|the guests) |guest )?(?:sa|must|should|has to)\b/;
const member = /^(?:sa|din|dintre|trebuie|este|are|pe|cu|of|must|should|has|is|on|can|with|who|needs|may|members?|external|internal|externi?|interna?|guests? (?:must|should|can))\b/;

export function groupCountProblems(text: string, query: Query, previous?: Query): string[] {
  if (query.intent === "facts" || (!group.test(text) && !previous?.groupConditions.length &&
      !query.groupConditions.length && previous?.resultType !== "groups" && previous?.resultType !== "ideas")) return [];

  const problems: string[] = [];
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
    explicit = true;
    const op = match[1];
    requireCount(/^(cel mult|maximum|at most)$/.test(op) ? "at_most" :
      /^(exact|exactly|doar|only)$/.test(op) ? "exactly" : "at_least", numbers[match[2]] ?? Number(match[2]));
  }
  if (!explicit && implied.test(text)) requireCount("at_least", 1);

  for (const { condition, count, operator } of query.groupConditions) {
    if (count === query.groupSize && operator !== "at_most") continue;
    const repeated = "field" in condition && condition.field !== "external" && condition.field !== "talentId" &&
      query[condition.field].some((value) => value === condition.value) && query[condition.field].length === 1;
    if (repeated || isDeepStrictEqual(condition, query.condition)) {
      problems.push("groupConditions: remove the duplicate counted criterion from the common filters");
    }
  }
  return problems;
}
