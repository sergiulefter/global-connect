import { experienceTests, realitySkill, type Condition } from "../../shared/condition";
import type { Query, QueryInput } from "../../shared/query";
import { plain } from "./interpretEvidence";

const same = /\b(?:acelasi proiect|aceeasi (?:serie|emisiune|productie)|same (?:project|series|show|production))\b/;
const separate = /\b(?:proiecte (?:diferite|distincte|separate)|(?:different|distinct|separate) projects)\b/;

function setRelation(condition: Condition, together: boolean): Condition {
  if (!("and" in condition)) return condition;
  return together ? { and: condition.and, sameProject: true } : { and: condition.and };
}

// A short edit applies to the whole current conjunction. Retain all other
// filters, including those which the model cannot write.
export function experienceEdit(question: string, current?: Query) {
  const c = current?.condition;
  if (!c || !("and" in c) || experienceTests(c).length < 2) return;
  const text = plain(question).replace(/[?!.]+$/, "");
  if (!/^(?:(?:dar|si|and|but|what about) )?(?:(?:in|din|on) )?(?:acelasi proiect|(?:the )?same project|proiecte (?:diferite|distincte|separate)|(?:different|distinct|separate) projects)$/.test(text)) return;
  return { ...current, condition: setRelation(c, same.test(text)) };
}

// Guard the distinction even when a plausible model answer drops one
// experience, or narrows a series to episodes only.
export function experienceProblem(text: string, fields: QueryInput, previous?: Query) {
  if (fields.projectFacts || fields.unverified?.length || fields.intent !== "facts") return;
  const series = /\b(?:seri[ei] video|video series)\b/.test(text);
  const episode = /\b(?:episod(?:ul|e|ele)?|episodes?)\b/.test(text);
  const competition = /\b(?:concurs reality de aventura|adventure reality (?:competition|show))\b/.test(text);
  const both = competition && series && /\b(?:si|and)\b/.test(text) &&
    !/\b(?:sau|or|not|never|nu|fara|without|n-a|nici)\b/.test(text);
  let c = fields.condition;
  if (both && fields.skillIds?.includes(realitySkill) && c && !("or" in c || "not" in c)) {
    const group = "and" in c ? c : { and: [c] };
    if (!group.and.some(item => "field" in item && item.value === realitySkill)) {
      c = { ...group, and: [...group.and, { field: "skillIds", value: realitySkill }] };
    }
    fields.skillIds = fields.skillIds.filter(value => value !== realitySkill);
  }
  const tests = c ? experienceTests(c) : [];
  if (series !== episode && /^(?:cine a (?:fost|aparut|participat) intr-(?:o|un)|who (?:appeared|participated) (?:in|on) an?) (?:serie video|video series|episod|episode)[?!.]*$/.test(text)) {
    const type = series ? "video_series" : "episode";
    if (!tests.some(test => test.every(item => "history" in item &&
      item.history.types?.length === 1 && item.history.types[0] === type))) return "Use history with types [" + type + "]";
  }
  if (both && !episode) {
    const race = tests.some(test => test.every(item => "field" in item && item.value === realitySkill));
    const show = tests.some(test => test.every(item => "history" in item && item.history.types?.length === 1 && item.history.types[0] === "video_series"));
    if (!race || !show) return "Use separate required tests for the adventure reality Skill and video_series history";
  }
  if (!c || !("and" in c) || tests.length < 2) return;
  const together = same.test(text) && !/\b(?:nu in|not in|not on|never in|niciodata in)\b/.test(text);
  const keep = previous?.condition && "and" in previous.condition && previous.condition.sameProject;
  fields.condition = setRelation(c, together || (!!keep && !separate.test(text)));
}
