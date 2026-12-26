import type { ActiveData } from "../../shared/activeData";
import { simpleParticipation } from "./interpretCounts";
import { namedTalents } from "./interpretNames";
import { refusal } from "./interpretScope";
import type { InterpretResult, ScopeReason } from "../../shared/api";
import { fillQueryDefaults, type Query } from "../../shared/query";
import { words } from "./interpretSeries";

// Credit checks run after Interpret. Even a well-formed Query can be about
// the wrong subject, such as a performer's production work instead of a song.
export function unsupportedClaim(question: string, current?: Query): ScopeReason | undefined {
  const text = words(question);
  const unspecifiedShow = /\b(?:podcast(?:ul)? (?:necunoscut|nespecificat|nenumit|neidentificat)|(?:unknown|unspecified|unnamed|unidentified) podcast)\b/;
  if (unspecifiedShow.test(text) && /\b(?:a fost|a aparut|a participat|was|were|has been|did|appeared|appearances|how many times|de cate ori)\b/.test(text)) {
    return "missing_podcast";
  }
  const opponent = /\b(?:opponents?|adversari?|adversare|adversara)\b/.test(text);
  if (opponent) {
    if (/\b(?:would|could|should|make good|ar putea|ar fi|s ar potrivi|ca adversari|viitori)\b/.test(text)) return "opponent_fit";
    if (/\b(?:was|were|been|fost|au avut)\b/.test(text)) return "pair_history";
  }

  const recordings = /\b(?:songs?|tracks?|recordings?|piese|piesa|piesele|melodie|melodii|melodiile)\b/.test(text);
  const absent = /\b(?:without (?:a |any )?(?:music |audio )?producers?|no producer|fara (?:un )?producator|nu (?:au|are) producator)\b/.test(text);
  const followUp = current?.projectFacts?.kind === "songs" && /^(?:and |but |dar |si )?(?:without|fara|only|doar)\b/.test(text);
  if (absent && (recordings || followUp) &&
      !/\b(?:new song|new track|piesa noua|melodie noua|create|creeaza)\b/.test(text)) return "producer_absence";

  // Keep the partner and the performance in the same clause. In an
  // idea "with X, one member must sing live" describes a casting Skill.
  const shared = /\b(?:sings?|sang|sung|performed|canta|cantat|interpretat) (?:live (?:with|together|cu|impreuna|alaturi de)|(?:with|together|cu|impreuna|alaturi de) (?:\w+ ){0,5}live)\b/;
  const reverse = /^(?:cu cine|alaturi de cine|who (?:has|did))\b.*\b(?:cantat live|sung live with|sing live with)\b/;
  const past = /\b(?:sang|sung|performed|cantat|interpretat)\b/.test(text);
  const casting = /\b(?:could|can|would|should|recommend|suggest|poate|pot|ar putea|recomanda|propune|stie|sa cante)\b/;
  const setlist = /\b(?:what songs?|which songs?|ce piese|ce melodii|setlist)\b/.test(text) &&
    /\b(?:live|festival|concert|beach please)\b/.test(text) && /\b(?:sing|sang|performed|cantat|interpretat|play|played)\b/.test(text);
  if (setlist && !casting.test(text)) return "live_performance";
  if ((shared.test(text) || reverse.test(text)) && (past || !casting.test(text))) return "live_performance";

  // Bind the quantity to past partners. A request to recommend two people
  // who worked with someone is a result limit, not a partner count.
  const quantity = /\b(?:how many|cati|cate|(?:at most|at least|exactly|maximum|minimum|cel putin|cel mult|exact) \w+) (?:de )?(?:(?:different|distinct|unique) )?(?:collaborators?|partners?|parteneri|colaboratori|people|persons|persoane|oameni|artisti|artists)\b/.exec(text);
  if (!quantity) return;
  const prior = text.slice(0, quantity.index);
  if (/\b(?:worked|collaborated|colaborat|lucrat) (?:with|cu) $/.test(prior) ||
      /^(?:cu )?(?:how many|cati|cate)\b/.test(text) && /\b(?:worked|collaborated|colaborat|lucrat)\b/.test(text) ||
      /(?:collaborators?|partners?|parteneri|colaboratori)$/.test(quantity[0]) && !/^(?:recommend|suggest|find|recomanda|propune|caut)\b/.test(prior)) {
    return "collaborator_count";
  }
}

// Match complete questions so an explicit song, period or casting brief
// cannot disappear when the model gets the unit wrong.
export function collaborationCount(question: string, data: ActiveData): InterpretResult | undefined {
  const text = words(question);
  const partner = /^(?:who (?:has )?(?:worked|collaborated) with|who has|cine a (?:lucrat|colaborat) cu|cine are) (.+?) (?:de )?(?:(?:different|distinct|unique) )?(?:collaborators?|partners?|people|persons|persoane|oameni|colaboratori|parteneri)(?: diferite| diferiti| distincti| distincte| unici)?$/.exec(text);
  // A requested number of people to return isn't a count of past partners.
  const explicit = partner && /\b(?:with|cu|collaborators?|partners?|colaboratori|parteneri)\b/.test(text);
  const history = simpleParticipation(explicit ? "who has " + partner[1] + " collaborations" : text, data);
  if (history?.link === "direct") {
    const projects = fillQueryDefaults({ intent: "facts", condition: { history } });
    const people = fillQueryDefaults({ intent: "facts", condition: { history: { ...history, countBy: "collaborators" } } });
    return explicit ? { query: people, warnings: [] } : refusal(question, "collaboration_unit", [projects, people]);
  }
  const named = /^(?:cu (?:cati|cate) (?:oameni|persoane|colaboratori|parteneri)(?: diferiti| diferite)? a (?:colaborat|lucrat) (.+)|how many (?:different |distinct )?(?:people|collaborators|partners) (?:has|did) (.+) (?:work(?:ed)?|collaborated?) with)$/.exec(text);
  if (named) {
    const [talent, other] = namedTalents(named[1] || named[2], data);
    if (!talent || other) return refusal(question, "clarify");
    const history = { link: "direct" as const, withTalentId: talent.id };
    return { query: fillQueryDefaults({ intent: "facts", condition: { history } }), warnings: [] };
  }
}

export function asksForFit(rest: string) {
  const text = words(rest.replaceAll("|", " talent "));
  const pair = text.replace(/\btalent (?:si|cu|and|with) talent\b/, "pair");
  return /^(?:cat de bine )?(?:se potrivesc|s ar potrivi|ar merge|sunt compatibili) pair(?: bine)?(?: impreuna)?$/.test(pair) ||
    /^pair (?:se potrivesc|s ar potrivi|ar merge|sunt compatibili)(?: bine)?(?: impreuna)?$/.test(pair) ||
    /^(?:would|could|do|are|can) pair (?:work (?:well )?together|fit(?: well)?(?: together)?|(?:be )?(?:compatible|a good fit|a good match)|make a good team)$/.test(pair);
}
