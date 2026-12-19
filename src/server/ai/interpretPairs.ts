import { namedTalents } from "./interpretNames";
import type { ActiveData } from "../../shared/activeData";
import type { InterpretResult } from "../../shared/api";
import type { Condition, HistoryFilter } from "../../shared/condition";
import { fillQueryDefaults, querySchema, supportsPairHistory, type PairHistory, type Query, type QueryInput } from "../../shared/query";
import { refusal } from "./interpretScope";
import { words } from "./interpretSeries";

const newPerformance = { kind: "performance", mode: "never_worked" } as const;
const performed = { kind: "performance", mode: "worked_before" } as const;
const noPodcast = { kind: "podcast", mode: "never_worked" } as const;
const entertainment = { kind: "entertainment", mode: "worked_before" } as const;

function answer(fields: QueryInput): InterpretResult {
  return { query: fillQueryDefaults(fields), warnings: [] };
}

function casting(text: string): QueryInput {
  const gender = /\b(?:artista|artiste|cantareata|cantarete|female|femei)\b/.test(text) ? "female"
    : /\b(?:male|barbat|barbati)\b/.test(text) ? "male" : undefined;
  const people = /\b(?:persoane|people|femei|barbati)\b/.test(text);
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

function refinement(text: string): PairHistory | undefined {
  if (/^(?:fara (?:un )?podcast(?: impreuna)?|(?:no|without) (?:a )?(?:shared )?podcasts?(?: together)?)$/.test(text)) return [noPodcast];
  if (/^(?:doar cei care au cantat impreuna|only those who (?:have sung|sang) together)$/.test(text)) return [performed];
  if (/^(?:fara piese impreuna|no songs together|without shared songs)$/.test(text)) return [newPerformance];
}

// Consume a complete clause, including negation. A partially understood
// exclusion must never turn into "no previous work of any kind".
const sharedPerformance = /^(?:care au? (?:mai )?cantat (?:deja )?impreuna|(?:who|that) (?:(?:have|has) )?(?:sung|sang|performed) together)\b/;
const noPodcastRo = /^(?:dar|si) (?:nu au?|n au?) (?:facut|avut|fost|aparut|participat) (?:niciodata )?(?:impreuna )?(?:(?:la|in|pe) )?(?:un |niciun |acelasi |vreun )?podcast(?: impreuna)?$/;
const noPodcastEn = /^(?:but|and) (?:(?:have|has) )?never (?:did|done|made|recorded|appeared on|been on|appeared together on|been together on) (?:(?:a|the same) )?podcast(?: together)?$/;

function groupRules(text: string): PairHistory | undefined {
  const singing = sharedPerformance.exec(text);
  if (!singing) return;
  const rest = text.slice(singing[0].length).trim();
  if (!rest) return [performed];
  if (noPodcastRo.test(rest) || noPodcastEn.test(rest) ||
      refinement(rest)?.[0].kind === "podcast") return [performed, noPodcast];
}

export function pairQuestion(question: string, data: ActiveData, current?: Query): InterpretResult | undefined {
  const text = words(question);
  const clarify = () => refusal(question, "clarify");
  const named = (name: string) => {
    const rows = namedTalents(name, data);
    return rows.length === 1 ? rows[0].id : undefined;
  };
  const only = /^(?:doar|numai|only|just) (artiste|cantarete|femei|barbati|(?:female|male) (?:singers|artists))$/.exec(text);
  if (only && current) {
    if (current.projectFacts) return clarify();
    const { talentTypes, condition } = casting(only[1]);
    if (!condition || (talentTypes && current.talentTypes.length && !current.talentTypes.includes("singer"))) return clarify();
    const prior = current.condition;
    const keep = prior && "and" in prior ? prior.and : prior ? [prior] : [];
    const others = keep.filter((c) => !("field" in c && c.field === "gender"));
    const next = others.length ? { and: [...others, condition] } : condition;
    const parsed = querySchema.safeParse({ ...current, talentTypes: talentTypes ?? current.talentTypes, condition: next });
    return parsed.success ? answer(parsed.data) : clarify();
  }
  const change = refinement(text);
  if (change && current) {
    if (!supportsPairHistory(current)) return clarify();
    const keep = current.pairHistory?.filter((r) => r.kind !== change[0].kind) ?? [];
    return answer({ ...current, pairHistory: [...keep, ...change] });
  }

  const crew = /^(cine a produs (?:muzica|piese) pentru|who (?:has )?produced (?:music|songs) for|cine a regizat videoclipuri pentru|who directed music videos for) (.+?)(?: (fara sa cante (?:alaturi de|cu) (?:ea|el)|without (?:ever )?singing (?:alongside|with) (?:her|him|them)))?$/.exec(text);
  if (crew) {
    const id = named(crew[2]);
    if (!id) return clarify();
    const credit = musicHistory(id, /regizat|directed/.test(crew[1]) ? "director" : "producer");
    return answer({ intent: "facts", condition: crew[3] ? { and: [credit, musicHistory(id, "performer", true)] } : credit });
  }

  const first = firstSong(text);
  if (first) {
    const anchorId = named(first.name);
    if (!anchorId) return clarify();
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
      if (!anchorId) return clarify();
      return answer({ ...subject, anchorType: "talent", anchorId,
        ...(name && { projectType: "song", pairHistory: [newPerformance] }) });
    }
    if (/\b(?:nu a|n a|never|hasn t)\b/.test(partner[2]) && /\b(?:piesa|melodie|song|track|cantat|sung)\b/.test(partner[2])) return clarify();
  }

  const absent = /^(?:cine (?:nu a|n a) (?:mai )?cantat (?:niciodata )?(?:cu|alaturi de)|who has never (?:sung|recorded a song) with) (.+)$/.exec(text);
  if (absent) {
    const id = named(absent[1]);
    return id ? answer({ intent: "facts", condition: musicHistory(id, "performer", true) }) : clarify();
  }

  const team = /^(?:(?:un|a) )?(duo|trio) (.+)$/.exec(brief);
  if (team) {
    const groupSize = team[1] === "trio" ? 3 : 2;
    const pairHistory = groupRules(team[2]);
    if (pairHistory) return answer({ resultType: "groups", groupSize, pairHistory });
    if (sharedPerformance.test(team[2])) return clarify();
    // Only take a bare casting request. Two fixed names or a format
    // description still need the creative brief and placement logic.
    const withName = /^(?:cu|with) (.+)$/.exec(team[2]);
    const anchorId = withName && named(withName[1]);
    if (anchorId) return answer({ resultType: "groups", groupSize, anchorId, anchorType: "talent" });
  }

  const group = /^(doi|doua|trei|two|three|2|3) ((?:(?:female|male) )?(?:artisti|artiste|cantareti|cantarete|artists|singers|persoane|people))(?: (.+))?$/.exec(brief);
  if (group) {
    const rules = group[3] ? groupRules(group[3]) : undefined;
    if (rules || (!group[3] && casting(group[2]).condition)) return answer({
      ...casting(group[2]),
      groupSize: /^(?:trei|three|3)$/.test(group[1]) ? 3 : 2, pairHistory: rules,
    });
    if (group[3] && sharedPerformance.test(group[3])) return clarify();
  }

  const fresh = /^(?:o (?:colaborare muzicala noua|noua colaborare muzicala)|a new (?:music|musical) collaboration)\b/.exec(brief);
  if (fresh) {
    const rest = brief.slice(fresh[0].length).trim();
    const together = /^(?:(?:dar )?intre (?:doua |doi )?(?:persoane|artisti) care au (?:mai )?(?:lucrat|colaborat) impreuna in (?:entertainment|divertisment)|(?:but )?between (?:two )?(?:people|artists) who (?:have )?(?:already )?worked together in entertainment)$/.test(rest);
    const withTalent = /^(?:cu|with) (.+)$/.exec(rest);
    if (withTalent) {
      const anchorId = named(withTalent[1]);
      if (!anchorId) return clarify();
      return answer({ anchorType: "talent", anchorId, projectType: "song", talentTypes: ["singer"], pairHistory: [newPerformance] });
    }
    if (rest && !together) return clarify();
    return answer({ talentTypes: ["singer"], projectType: "song", pairHistory: together ? [newPerformance, entertainment] : [newPerformance] });
  }

  const listing = /^(?:arata mi|listeaza|show me|list)(?: toate| all)? (artiste|artistele|cantarete|cantaretele|femei|barbati|(?:female|male) (?:singers|artists))$/.exec(text);
  if (listing) return answer({ ...casting(listing[1].replace(/le$/, "")), intent: "facts" });

  if (/^(?:o artista|o cantareata|a (?:female|male) (?:artist|singer))$/.test(brief) && text !== brief) {
    return answer({ ...casting(brief), resultType: "people" });
  }
  // Pause if a more complex brief would silently lose its casting criterion.
  if (/\b(?:(?:o|ce|care) (?:artista|cantareata)|doua artiste|trei artiste|(?:female|male) (?:singers?|artists?))\b/.test(brief)) return clarify();
}
