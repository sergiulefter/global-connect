import { explainOrder } from "@/engine/order";
import type { Opportunity, Reason } from "@/shared/opportunity";
import { opportunityName } from "./cardText";
import { formatNumber, formatReach } from "./format";
import type { Names } from "./sentences";
import { translate } from "./translate";

export function projectAudienceNote(o: Opportunity, { lang }: Names) {
  const audience = o.reasons.find(r => r.component === "audience");
  if (!o.project || !audience || audience.applicable) return null;
  return translate(lang, "card.neutralAudience", { points: audience.points, max: audience.maxPoints });
}

// Name the members who change, without attributing the full group score to them.
function option(o: Opportunity, other: Opportunity, names: Names) {
  if (!o.project && o.members.length > 1) {
    const different = o.members.filter(m => !other.members.some(x => x.id === m.id));
    if (different.length && different.length < o.members.length) {
      return translate(names.lang, "card.groupWith", { names: names.list(different.map(m => m.name)) });
    }
  }
  return opportunityName(o, names);
}

/** Details compares neighbours. Compare can receive any two results in either click order. */
export function rankingSummary(a: Opportunity, b: Opportunity, names: Names) {
  const { first, second, by, homeOnly, homeDecides, ahead, behind } = explainOrder(a, b);
  const { lang } = names;
  const pair = {
    first: option(first.item, second.item, names), second: option(second.item, first.item, names),
    score: first.item.score, other: second.item.score,
  };
  const lines: string[] = [];
  const missingCount = by === "reach" && second.item.members.every(m => m.reach === null);
  if (by === "reach") {
    // When compact labels coincide, show the actual values that broke the tie.
    const compact = (value: number) => formatReach(value, lang, 2);
    const format = compact(first.reach) === compact(second.reach) ? (value: number) => formatNumber(value, lang) : compact;
    lines.push(translate(lang, missingCount ? "card.missingTie" : a.members.length > 1 ? "card.groupTie" : "card.followerTie",
      { ...pair, more: format(first.reach), less: format(second.reach) }));
  } else if (by === "id") {
    lines.push(translate(lang, "card.displayTie", pair));
  } else {
    lines.push(translate(lang, "card.scoreOrder", pair));
  }
  if (by !== "score" && !a.project && !missingCount && [...a.members, ...b.members].some(m => m.reach === null)) {
    lines.push(translate(lang, "card.unknownFollowers"));
  }

  if (homeOnly) lines.push(translate(lang, "card.homeOnly"));
  else if (homeDecides) lines.push(translate(lang, "card.homeDecides"));
  const difference = (name: string, high: Reason, low: Reason) => {
    const label = translate(lang, `reason.${high.component}.label`);
    const args = { name, label, points: high.points, other: low.points, delta: high.points - low.points };
    if (!high.applicable || !low.applicable) {
      return translate(lang, "card.neutralDifference", args);
    }
    return translate(lang, "card.pointAdvantage", args);
  };
  if (ahead && !(homeDecides && ahead.reason.component === "home")) {
    lines.push(difference(pair.first, ahead.reason, ahead.other));
  }
  if (behind) lines.push(difference(pair.second, behind.other, behind.reason));
  return lines.join(" ");
}
