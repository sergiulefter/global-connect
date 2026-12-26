import type { ActiveData } from "../../shared/activeData";
import { leaves, type Condition } from "../../shared/condition";
import { fillQueryDefaults, type QueryInput } from "../../shared/query";
import { EXTERNAL_DIVISION_ID } from "../../shared/records";
import { plain } from "./interpretEvidence";
import { counts, creditCount } from "./interpretCounts";
import { words } from "./interpretSeries";

const castingBrief = (question: string) => words(question).replace(/^(?:find|recommend|suggest|caut|vreau|recomanda|propune|gaseste)(?: mi| me)? /, "");

// A song and a music video can describe either two credits per guest or
// two complementary positions. Do not lose other constraints on a longer brief.
export function guestCredits(question: string) {
  const brief = castingBrief(question);
  const rest = /^(?:(?:two|2) guests|(?:doi|2) invitati) (.+)$/.exec(brief)?.[1];
  if (!rest) return;
  const shared = /^(?:(each|fiecare|ambii) )?(?:with|cu) (?:a|one|o) (?:song|piesa) (?:and|si) (?:(?:a|another|one|un|alt|un alt) )?(?:music video|video|videoclip)(?: (each|fiecare))?$/.exec(rest);
  const split = /^(?:one with (?:a|one) song and the other with (?:a|one) (?:music )?video|unul cu o piesa si celalalt cu un videoclip)$/.test(rest);
  if (!shared && !split) return;
  const credits: Condition[] = [{ history: { types: ["song"] } }, { history: { types: ["music_video"] } }];
  const each = fillQueryDefaults({ roles: ["guest"], condition: { and: credits } });
  const separate = fillQueryDefaults({ roles: ["guest"], positions: credits });
  if (split) return { query: separate };
  if (shared?.[1] || shared?.[2]) return { query: each };
  return { choices: [each, separate] };
}

// Recover only complete briefs. A following clause could name a Project,
// change the scope of a count or add a filter to just one guest.
export function simpleGroup(question: string, data: ActiveData): QueryInput | undefined {
  const brief = castingBrief(question);
  const roles = /^(?:a |o |un )?(host|guest|gazda|invitat) (?:and|si) (?:a |o |un )?(host|guest|gazda|invitat)$/.exec(brief);
  if (roles) {
    const slots = [roles[1], roles[2]].map(r => r === "host" || r === "gazda" ? "host" as const : "guest" as const);
    if (slots[0] !== slots[1]) return { resultType: "groups", roleSlots: slots };
  }

  const guests = /^(two|three|doi|trei|2|3) (?:guests|invitati) (?:each |fiecare )?(?:with|cu) (.+ (?:credits?|appearances?|credite?|aparitie|aparitii))(?: each| fiecare)?$/.exec(brief);
  if (!guests) return;
  const history = creditCount(guests[2], data);
  if (!history) return;
  const count = counts[guests[1]] ?? Number(guests[1]);
  return { resultType: "groups", groupSize: count === 3 ? 3 : 2, roles: ["guest"], condition: { history } };
}

// A single Skill requested of one member must not screen out the rest.
// Check the whole final clause before moving a misplaced common filter.
function memberSkill(text: string, fields: QueryInput) {
  if (fields.skillIds?.length !== 1 || fields.resultType !== "groups") return;
  const clause = /\b(?:(?:cel putin )?(?:unul|una) sa|(?:at least )?one (?:member )?(?:must|should)) (.+)$/.exec(text);
  if (!clause || /\b(?:numai|doar|exact|cel mult|only|exactly|at most|no more than)\s+$/.test(text.slice(0, clause.index))) return;
  const skill = fields.skillIds[0];
  const improv = skill === "skl_improvisation" && /^(?:improvizeze(?: bine)?|improvise|be good at improvisation)$/.test(clause[1]);
  const live = skill === "skl_live_singing" && /^(?:cante live|sing live)$/.test(clause[1]);
  if (!improv && !live) return;
  fields.groupConditions = [{ operator: "at_least", count: 1, condition: { field: "skillIds", value: skill } }];
  delete fields.skillIds;
}

// "One ... the other" requires different people. Two independent minima
// can overlap. Move the entire condition so each person's filters stay together.
export function memberScope(question: string, fields: QueryInput) {
  if (fields.roleSlots?.length || fields.intent === "facts" ||
      (fields.resultType && fields.resultType !== "groups" && fields.resultType !== "ideas")) return;
  const text = words(question);
  const minima = text.match(/\b(?:at least one (?:member |person )?(?:must|should|can|with|has|is)|cel putin un(?:ul|a) (?:sa|cu))\b/g);
  const rules = fields.groupConditions ?? [];
  const positions = fields.positions ?? [];
  if (!positions.length && !rules.length) return memberSkill(text, fields);
  if (rules.length === 2 && !positions.length && rules.every(r => r.count === 1 && r.operator === "at_least") &&
      /\b(?:one|unul|una)\b.+\b(?:the other|celalalt|cealalta) (?:must|should|can|has|is|with|sa|cu|care)\b/.test(text)) {
    fields.positions = rules.map(r => r.condition);
    delete fields.groupConditions;
  } else if (positions.length === 2 && !rules.length && minima?.length === 2 &&
      /\b(?:and at least one|si cel putin un(?:ul|a))\b/.test(text)) {
    fields.groupConditions = positions.map(condition => ({ operator: "at_least", count: 1, condition }));
    delete fields.positions;
  }
}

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
