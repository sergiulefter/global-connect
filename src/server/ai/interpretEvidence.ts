import { missingCampaignHistory } from "../../engine/conditions";
import { indexData } from "../../engine/indexData";
import type { ActiveData } from "../../shared/activeData";
import type { Query } from "../../shared/query";

export const plain = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[\u2018\u2019`]/g, "'").replace(/\s+/g, " ").trim();

// Only short, unambiguous single questions can skip Interpret. Mixed requests
// and refinements need their other fields and the model's new/refine decision.
const standalone = /^(?:cine (?:nu )?a (?:facut|avut|promovat|derulat) (?:o )?campani(?:e|i|a) (?:pentru )?nibiru|who (?:has )?(?:never )?(?:worked on|appeared in|did|ran) (?:a |the )?(?:nibiru campaigns?|campaigns? for nibiru))[?.!]*$/;

export function standaloneCampaign(question: string) {
  return standalone.test(plain(question));
}

// Require a historical predicate governing the campaign itself. "Appeared
// at NIBIRU and worked on a campaign" has two independent scopes.
export function missingNibiruCampaign(question: string, data: ActiveData, today: string) {
  const text = plain(question);
  if (!/\b(?:worked on|appeared in|did|ran|done|history of|facut|avut|promovat|derulat|aparut in|fost in|apare in|istoric de) (?:a |the |o |vreo |any )?(?:nibiru campaigns?|campaigns? for nibiru|campani\w* (?:pentru |la )?nibiru)\b/.test(text)) return false;
  const project = data.projects.find((p) => plain(p.title) === "nibiru");
  if (!project) return true;
  return missingCampaignHistory(
    { history: { projectId: project.id, types: ["brand_campaign"] } }, indexData(data, today),
  );
}

/** Unknown requirements block both intents. Only an explicit exclusion
 * or a future casting subject can safely remain just a warning. */
export function requiredNames(question: string, intent: Query["intent"] | undefined, names: string[], start?: string) {
  const text = plain(question);
  return names.filter((name) => {
    if (intent === "facts") return true;
    const words = plain(name);
    const prefix = text.slice(0, text.indexOf(words)).trimEnd();
    if (/\b(?:excluding|except|apart from|but not|exclude|fara|mai putin|exceptand)$/.test(prefix)) return false;
    if (!start || plain(start) !== words) return true;
    // A separate history clause can accompany a future casting subject.
    const clause = prefix.split(/\b(?:who|that|care|and|si)\b|[,!?]/).at(-1) ?? "";
    return /\b(?:previously|previous|history|worked|appeared|collaborated|never|past|prior|before|istoric|anterior|lucrat|aparut|colaborat|facut|participat|niciodata)\b/.test(clause);
  });
}

/** Whether `words` stand in `text` as whole words: "Toni" is not in "Antonia". Both are `plain`. */
export function wordPattern(words: string) {
  const escaped = words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "gu");
}

export function hasWords(text: string, words: string): boolean {
  return wordPattern(words).test(text);
}

/** The names of the Talents, the Project and the Brand a Query names. */
function namesUsedBy(query: Query, data: ActiveData): string[] {
  const talentIds = new Set([...query.excludeTalentIds, ...query.additionalTalentIds]);
  if (query.anchorType === "talent" && query.anchorId !== null) talentIds.add(query.anchorId);
  return [
    ...data.talents.filter((t) => talentIds.has(t.id)).map((t) => t.name),
    ...data.projects.filter((p) => query.anchorType === "project" && p.id === query.anchorId).map((p) => p.title),
    ...data.brands.filter((b) => query.anchorType === "brand" && b.id === query.anchorId).map((b) => b.name),
  ];
}

/**
 * An unknown name is shown to the user, so it may only be words of the user
 * about something the lists do not have: it is written in the question, it
 * is not a name of the lists, and it is not a piece of a name the Query
 * itself uses ("A fost o Glumă" next to the Anchor "A fost o Glumă cu ...").
 */
export function unknownNameProblems(names: string[], question: string, query: Query, data: ActiveData): string[] {
  const asked = plain(question);
  const known = new Set([...data.talents, ...data.brands].map((r) => plain(r.name)));
  for (const project of data.projects) known.add(plain(project.title));
  const used = namesUsedBy(query, data);
  return names.flatMap((name) => {
    const words = plain(name);
    if (!hasWords(asked, words)) return [`unknownNames: "${name}" is not written in the question; list only names copied from the question`];
    if (known.has(words)) return [`unknownNames: "${name}" is a name of the lists; use its id instead`];
    // Only a piece of a used name. A longer name is another person: "Antonia Bennett" is not Antonia.
    const sameAs = used.find((usedName) => hasWords(plain(usedName), words));
    if (sameAs !== undefined) return [`unknownNames: "${name}" is "${sameAs}", which your answer already uses; it is not unknown`];
    return [];
  });
}

/** ai.md, a name the data does not have: it stands in only through a Segment or a Genre Anchor. */
export function unknownStartProblems(start: string | undefined, names: string[], query: Query): string[] {
  if (start === undefined) return [];
  if (!names.some((name) => plain(name) === plain(start))) return [`unknownStart: "${start}" is not in unknownNames; write it there too`];
  if (query.anchorType !== null && query.anchorType !== "segment" && query.anchorType !== "genre") {
    return [`unknownStart: for "${start}" the Anchor is the Audience Segment of its public or a Genre, or there is no Anchor`];
  }
  return [];
}
