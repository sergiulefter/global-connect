import type { PairHistory, PairPeriod, Query } from "../../shared/query";

type Rule = PairHistory[number];
const performed = { kind: "performance", mode: "worked_before" } as const;
const podcastCredit = { kind: "podcast", mode: "worked_before" } as const;
const noPodcast = { kind: "podcast", mode: "never_worked" } as const;
const noSongs = { kind: "performance", mode: "never_worked" } as const;

// Dates are parsed only within the clause that owns the shared credit.
// A conjunction inside a date range must not start a second rule.
function period(text: string, today: string): PairPeriod | undefined {
  const exclusive = /^(?:(?:dar|but) )?(?:doar|numai|exclusiv|only) /;
  const span = text.replace(exclusive, "");
  const only = exclusive.test(text) ? { only: true as const } : {};
  const single = /^(?:in |in anul )?((?:19|20)\d\d)$/.exec(span);
  const relative = /^(?:anul trecut|last year|anul acesta|this year)$/.test(span);
  const year = relative ? Number(today.slice(0, 4)) - (/trecut|last/.test(span) ? 1 : 0) : single?.[1];
  if (year) return { from: year + "-01-01", to: year + "-12-31", ...only };
  const range = /^(?:intre|between|din|from) ((?:19|20)\d\d) (?:si|and|pana in|to|through) ((?:19|20)\d\d)$/.exec(span);
  if (range && range[1] <= range[2]) return { from: range[1] + "-01-01", to: range[2] + "-12-31", ...only };
  const edge = /^(dupa|after|din|since|inainte de|before) ((?:19|20)\d\d)$/.exec(span);
  if (!edge) return;
  const n = Number(edge[2]);
  if (/before|inainte/.test(edge[1])) return { to: (n - 1) + "-12-31", ...only };
  return { from: (/after|dupa/.test(edge[1]) ? n + 1 : n) + "-01-01", ...only };
}

function dated(rule: Rule, text: string, today: string): Rule | undefined {
  if (!text) return rule;
  const window = period(text, today);
  if (!window || (window.only && rule.mode === "never_worked")) return;
  return { ...rule, period: window };
}

const singing = /^(?:care au? (?:mai )?cantat (?:deja )?impreuna|(?:who|that) (?:(?:have|has) )?(?:sung|sang|performed) together)\b/;
const podcastRo = /\b(?:dar|si) (?:nu au?|n au?) (?:facut|avut|fost|aparut|participat) (?:niciodata )?(?:impreuna )?(?:(?:la|in|pe) )?(?:un |niciun |acelasi |vreun )?podcast(?: impreuna)?\b/;
const podcastEn = /\b(?:but|and) (?:(?:have|has) )?(?:never|did not|didn t|haven t|have not|not) (?:do|did|done|make|made|record|recorded|appear on|appeared on|been on|appear together on|appeared together on|been together on) (?:(?:a|the same) )?podcast(?: together)?\b/;
const withoutPodcast = /\b(?:(?:si|dar|and|but) )?(?:fara (?:un )?podcast(?: impreuna)?|(?:no|without) (?:a )?(?:shared )?podcasts?(?: together)?)\b/;

export function groupRules(text: string, today: string): PairHistory | "unsupported" | undefined {
  const shared = singing.exec(text);
  if (!shared) {
    const excluded = /^(?:care (?:nu au?|n au?) (?:mai )?cantat impreuna|(?:who|that) (?:did not|didn t|have not|haven t|never) (?:sing|sung|sang) together)\b/.exec(text);
    const appearance = /^(?:care au? (?:fost|aparut) (?:impreuna (?:la|in) (?:un )?podcast|(?:la|in) acelasi podcast)|(?:who|that) (?:have |has )?(?:appeared|been) (?:together on a podcast|on the same podcast))\b/.exec(text);
    const podcast = withoutPodcast.exec(text);
    const prefix = excluded ?? appearance ?? (podcast?.index === 0 ? podcast : undefined);
    if (!prefix) return;
    const tail = text.slice(prefix[0].length).trim();
    if (prefix === podcast && !/\b(?:impreuna|shared|together)\b/.test(text)) return;
    const rule = dated(excluded ? noSongs : appearance ? podcastCredit : noPodcast, tail, today);
    return rule ? [rule] : "unsupported";
  }
  const rest = text.slice(shared[0].length).trim();
  const podcast = podcastRo.exec(rest) ?? podcastEn.exec(rest) ?? withoutPodcast.exec(rest);
  const vocals = dated(performed, podcast ? rest.slice(0, podcast.index).trim() : rest, today);
  if (!vocals) return "unsupported";
  if (!podcast) return [vocals];
  const excluded = dated(noPodcast, rest.slice(podcast.index + podcast[0].length).trim(), today);
  return excluded ? [vocals, excluded] : "unsupported";
}

export function pairRefinement(text: string, current: Query, today: string): Rule | "unsupported" | undefined {
  const previous = current.pairHistory;
  if (previous?.length && period(text, today)) {
    if (previous.length !== 1) return "unsupported";
    return dated(previous[0], text, today) ?? "unsupported";
  }
  const podcast = withoutPodcast.exec(text);
  const vocals = /^(?:doar cei care au cantat impreuna|only those who (?:have sung|sang) together)\b/.exec(text);
  const absent = /^(?:fara piese impreuna|no songs together|without shared songs)\b/.exec(text);
  const match = podcast?.index === 0 ? podcast : vocals ?? absent;
  if (!match) return;
  const rule = match === podcast ? noPodcast : match === vocals ? performed : noSongs;
  const tail = text.slice(match[0].length).trim();
  if (tail && !previous?.length && !period(tail, today) && !/\d{4}/.test(tail)) return;
  return dated(rule, tail, today) ?? "unsupported";
}

// A model-written individual history cannot express an unsupported dated pairing.
export function unresolvedPairPeriod(text: string, current?: Query) {
  if (!/\b(?:\d{4}|anul|year|luni|months|ani|years)\b/.test(text)) return false;
  if (current?.pairHistory && /^(?:doar |numai |only )?(?:(?:in|intre|between|after|before|dupa|since|din|from) (?:anul |the )?\d|anul |last |this |past |\d{4})/.test(text)) return true;
  if (/\b(?:prima (?:lor )?(?:piesa|melodie)|first (?:song|track))\b/.test(text) &&
      /\b(?:cu care|cu ce|could|should|can)\b/.test(text)) return true;
  return /\b(?:duo|trio|pair|pereche|artisti|artiste|singers|artists|cantareti|cantarete|doi|doua|trei|two|three|2|3)\b/.test(text)
    && /\b(?:impreuna|together|shared|acelasi podcast|same podcast)\b/.test(text)
    && /\b(?:cantat|sung|sang|performed|worked|lucrat|collaborated|colaborat|podcasts?|piese|songs)\b/.test(text);
}
