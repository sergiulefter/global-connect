import { groupRules, pairRefinement, unresolvedPairPeriod } from "./interpretPairPeriods";
import { refusal } from "./interpretScope";
import { namedTalents } from "./interpretNames";
import type { ActiveData } from "../../shared/activeData";
import type { InterpretResult } from "../../shared/api";
import type { Condition, HistoryFilter } from "../../shared/condition";
import { fillQueryDefaults, querySchema, supportsPairHistory, type Query, type QueryInput } from "../../shared/query";
import { words } from "./interpretSeries";

const newPerformance = { kind: "performance", mode: "never_worked" } as const;
const entertainment = { kind: "entertainment", mode: "worked_before" } as const;

function answer(fields: QueryInput): InterpretResult {
  return { query: fillQueryDefaults(fields), warnings: [] };
}

function casting(text: string): QueryInput {
  const gender = /\b(?:artista|artiste|cantareata|cantarete|female|femei)\b/.test(text) ? "female"
    : /\b(?:male|barbat|barbati)\b/.test(text) ? "male" : undefined;
  const people = /\b(?:persoane|oameni|people|femei|barbati)\b/.test(text);
  return { ...(people ? {} : { talentTypes: ["singer"] }), ...(gender && { condition: { field: "gender", value: gender } }) };
}

// Bind the requested profile separately from the named performer. Both
// word orders refer to the first song shared by the pair.
function firstSong(text: string) {
  const ro = /^cu (?:ce|care) (artista?|cantaret|cantareata) (?:ar putea|poate) (.+?) sa (?:scoata|lanseze|inregistreze|cante) prima (?:lor )?(?:piesa|melodie)(?: impreuna)?$/.exec(text);
  const en = /^(?:which|what) ((?:(?:female|male) )?(?:singer|artist)) (?:could|can|should) (?:record|release|sing) (?:her|his|their|a) first (?:song|track) with (.+)$/.exec(text);
  const partner = ro ?? en;
  if (partner) return { profile: partner[1], name: partner[2] };
  const reverse = /^(?:which|what) ((?:(?:female|male) )?(?:singer|artist)) (?:could|can|should) (.+?) (?:record|release|sing) (?:her|his|their|a) first (?:song|track) with$/.exec(text);
  if (reverse) return { profile: reverse[1], name: reverse[2] };
}

function partnerName(clause: string) {
  const ro = /^cu care (.+?) (?:nu a|n a) (?:mai )?(?:lansat|cantat|inregistrat|scos) (?:niciodata )?(?:nici ?o (?:piesa|melodie)|impreuna)$/.exec(clause);
  const en = /^(?:(?:who|that) )?(.+?) (?:has never|hasn t|never) (?:released|recorded|sung) (?:a (?:song|track) )?with$/.exec(clause);
  const reverse = /^(?:who has never (?:released|recorded|sung) (?:a (?:song|track) )?with|care (?:nu a|n a) (?:mai )?(?:cantat|lansat|scos) (?:niciodata )?(?:nici ?o piesa )?cu) (.+)$/.exec(clause);
  return ro?.[1] ?? en?.[1] ?? reverse?.[1];
}

// Each leaf checks a single Project. The positive and negative leaves can
// refer to different recordings, but must refer to the same named performer.
function musicHistory(withTalentId: string, role: "producer" | "director" | "performer", absent = false): Condition {
  const history: HistoryFilter = {
    types: role === "director" ? ["music_video"] : ["song", "music_video"],
    roles: role === "performer" ? ["lead", "featured"] : [role],
    withTalentId, withRoles: ["lead", "featured"], link: "direct",
    ...(absent && { max: 0 }),
  };
  return { history };
}

/** Only a complete reading answers here. The model reads everything else. */
export function pairQuestion(question: string, data: ActiveData, today: string, current?: Query): InterpretResult | undefined {
  const text = words(question);
  const named = (name: string) => {
    const rows = namedTalents(name, data);
    return rows.length === 1 ? rows[0].id : undefined;
  };
  // The model cannot see pairHistory. A roster-only refinement must keep
  // both the existing pair rules and their independent time windows.
  if (current?.pairHistory && /^(?:(?:only|just) internal(?: (?:people|artists|singers|talents))?|(?:doar|numai) (?:(?:cei|artisti|interpreti) din (?:grup|casa)|interni)|fara externi)$/.test(text)) {
    const singers = /\b(?:artisti|interpreti|artists|singers)\b/.test(text);
    if (!singers || !current.talentTypes.length || current.talentTypes.includes("singer")) {
      return answer({ ...current, includeExternal: false, ...(singers && { talentTypes: ["singer"] }) });
    }
  }
  const only = /^(?:doar|numai|only|just) (artiste|cantarete|femei|barbati|(?:female|male) (?:singers|artists))$/.exec(text);
  if (only && current) {
    if (current.projectFacts) return;
    const { talentTypes, condition } = casting(only[1]);
    if (!condition || (talentTypes && current.talentTypes.length && !current.talentTypes.includes("singer"))) return;
    const prior = current.condition;
    const keep = prior && "and" in prior ? prior.and : prior ? [prior] : [];
    const others = keep.filter((c) => !("field" in c && c.field === "gender"));
    const next = others.length ? { ...(prior && "and" in prior && prior), and: [...others, condition] } : condition;
    const parsed = querySchema.safeParse({ ...current, talentTypes: talentTypes ?? current.talentTypes, condition: next });
    return parsed.success ? answer(parsed.data) : undefined;
  }
  const change = current && supportsPairHistory(current) && pairRefinement(text, current, today);
  if (change === "unsupported") return refusal(question, "pair_period");
  if (change && current) {
    const keep = current.pairHistory?.filter((r) => r.kind !== change.kind) ?? [];
    return answer({ ...current, pairHistory: [...keep, change] });
  }

  const crew = /^(cine a produs (?:muzica|piese) pentru|who (?:has )?produced (?:music|songs) for|cine a regizat videoclipuri pentru|who directed music videos for) (.+?)(?: (fara sa cante (?:alaturi de|cu) (?:ea|el)|without (?:ever )?singing (?:alongside|with) (?:her|him|them)))?$/.exec(text);
  if (crew) {
    const id = named(crew[2]);
    if (!id) return;
    const credit = musicHistory(id, /regizat|directed/.test(crew[1]) ? "director" : "producer");
    return answer({ intent: "facts", condition: crew[3] ? { and: [credit, musicHistory(id, "performer", true)] } : credit });
  }

  const first = firstSong(text);
  if (first) {
    const anchorId = named(first.name);
    if (!anchorId) return refusal(question, "clarify");
    return answer({ ...casting(first.profile), anchorType: "talent", anchorId, projectType: "song", pairHistory: [newPerformance] });
  }

  const brief = text.replace(/^(?:vreau|caut|propune(?: mi)?|recomanda(?: mi)?|gaseste(?: mi)?|i want|recommend(?: me)?|suggest|find(?: me)?) /, "");
  const partner = /^(?:(?:o|un|a|an) )?((?:(?:female|male) )?(?:artista?|cantaret|cantareata|singer)) (.+)$/.exec(brief);
  if (partner) {
    const subject = casting(partner[1]);
    const name = partnerName(partner[2]);
    const forTalent = /^(?:pentru|for) (.+)$/.exec(partner[2]);
    const reference = name ?? (subject.condition && forTalent?.[1]);
    if (reference) {
      const anchorId = named(reference);
      if (!anchorId) return name ? refusal(question, "clarify") : undefined;
      return answer({ ...subject, anchorType: "talent", anchorId,
        ...(name && { projectType: "song", pairHistory: [newPerformance] }) });
    }
    if (/\b(?:nu a|n a|never|hasn t)\b/.test(partner[2]) && /\b(?:piesa|melodie|song|track|cantat|sung)\b/.test(partner[2])) return;
  }

  const absent = /^(?:cine (?:nu a|n a) (?:mai )?cantat (?:niciodata )?(?:cu|alaturi de)|who has never (?:sung|recorded a song) with) (.+)$/.exec(text);
  if (absent) {
    const id = named(absent[1]);
    return id ? answer({ intent: "facts", condition: musicHistory(id, "performer", true) }) : undefined;
  }

  const team = /^(?:(?:un|a) )?(duo|trio) (.+)$/.exec(brief);
  if (team) {
    const groupSize = team[1] === "trio" ? 3 : 2;
    const pairHistory = groupRules(team[2], today);
    if (pairHistory === "unsupported") return refusal(question, "pair_period");
    if (pairHistory) return answer({ resultType: "groups", groupSize, pairHistory });
    // Only take a bare casting request. Two fixed names or a format
    // description still need the creative brief and placement logic.
    const withName = /^(?:cu|with) (.+)$/.exec(team[2]);
    const anchorId = withName && named(withName[1]);
    if (anchorId) return answer({ resultType: "groups", groupSize, anchorId, anchorType: "talent" });
  }

  const group = /^(doi|doua|trei|two|three|2|3) ((?:(?:female|male) )?(?:artisti|artiste|cantareti|cantarete|interpreti|artists|singers|persoane|oameni|people))(?: (.+))?$/.exec(brief);
  if (group) {
    const rules = group[3] ? groupRules(group[3], today) : undefined;
    if (rules === "unsupported") return refusal(question, "pair_period");
    if (rules || (!group[3] && casting(group[2]).condition)) return answer({
      ...casting(group[2]),
      groupSize: /^(?:trei|three|3)$/.test(group[1]) ? 3 : 2, pairHistory: rules,
    });
  }

  if (unresolvedPairPeriod(text, current)) return refusal(question, "pair_period");

  const fresh = /^(?:o (?:colaborare muzicala noua|noua colaborare muzicala)|a new (?:music|musical) collaboration)\b/.exec(brief);
  if (fresh) {
    const rest = brief.slice(fresh[0].length).trim();
    const together = /^(?:(?:dar )?intre (?:doua |doi )?(?:persoane|artisti) care au (?:mai )?(?:lucrat|colaborat) impreuna in (?:entertainment|divertisment)|(?:but )?between (?:two )?(?:people|artists) who (?:have )?(?:already )?worked together in entertainment)$/.test(rest);
    const withTalent = /^(?:cu|with) (.+)$/.exec(rest);
    if (withTalent) {
      const anchorId = named(withTalent[1]);
      if (!anchorId) return;
      return answer({ anchorType: "talent", anchorId, projectType: "song", talentTypes: ["singer"], pairHistory: [newPerformance] });
    }
    if (rest && !together) return;
    return answer({ talentTypes: ["singer"], projectType: "song", pairHistory: together ? [newPerformance, entertainment] : [newPerformance] });
  }

  const listing = /^(?:arata mi|listeaza|show me|list)(?: toate| all)? (artiste|artistele|cantarete|cantaretele|femei|barbati|(?:female|male) (?:singers|artists))$/.exec(text);
  if (listing) return answer({ ...casting(listing[1].replace(/le$/, "")), intent: "facts" });

  if (/^(?:o artista|o cantareata|a (?:female|male) (?:artist|singer))$/.test(brief) && text !== brief) {
    return answer({ ...casting(brief), resultType: "people" });
  }
}
