import { namedTalents } from "./interpretNames";
import { isCompilation } from "../../shared/appearance";
import type { ActiveData } from "../../shared/activeData";
import type { InterpretResult } from "../../shared/api";
import type { Condition, HistoryFilter } from "../../shared/condition";
import { fillQueryDefaults, type QueryInput } from "../../shared/query";
import { wordPattern } from "./interpretEvidence";
import { episodeIds, seriesIn, twoShows, words } from "./interpretSeries";
import { refusal } from "./interpretScope";

// Read catalogue titles, never numbers inside an id, a date or a guest's name.
const number = /(?:\b(?:(?:s|season |sezonul )(\d+)\s*)?(?:episod(?:ul|ului|e)?|ep)\s*(?:nr |number )?#?\s*|#\s*)(\d+)\b/;

/** The number an episode title or a question gives, when it gives one. */
const episodeNumber = (text: string) => number.exec(words(text))?.[2];

/** Whether a Project is an episode with the number the question asks for. */
export function hasAskedNumber(question: string, project: { type: string; title: string } | undefined) {
  return project?.type === "episode" && episodeNumber(project.title) === episodeNumber(question);
}

export function numberedEpisode(question: string, data: ActiveData) {
  const text = words(question);
  const marker = number.exec(text);
  if (!marker) return;
  const remaining = text.replace(marker[0], " ").replace(/\s+/g, " ").trim();
  const series = seriesIn(remaining, data);
  if (!series.length && !/\b(?:episod(?:ul|ului|e)?|ep)\b/.test(text)) return;
  if (series.length !== 1 || number.test(text.replace(marker[0], " "))) return null;
  const [parent] = series;
  const matches = data.projects.filter((p) => {
    if (p.type !== "episode" || isCompilation(p) || p.parentId !== parent.id) return false;
    const candidate = number.exec(words(p.title));
    return candidate && Number(candidate[2]) === Number(marker[2]) && (!marker[1] || marker[1] === candidate[1]);
  });
  if (matches.length !== 1) return null;
  const rest = remaining.replace(wordPattern(parent.alias), " ").replace(/\s+/g, " ").trim();
  return { id: matches[0].id, rest };
}

// A general ability to guest says nothing about the Role in a given episode.
export function episodeGuestRole(text: string, fields: QueryInput) {
  if (fields.intent !== "facts" || !fields.condition || !("history" in fields.condition)) return;
  if (!/^(?:ce invitati au (?:aparut|fost|participat)|which guests (?:have )?appeared)\b.*\b(?:episoade|episodes)\b/.test(text)) return;
  const h = fields.condition.history;
  if (h.types?.length !== 1 || h.types[0] !== "episode" || h.roles?.some((role) => role !== "guest")) return;
  h.roles = ["guest"];
  if (fields.roles?.length === 1 && fields.roles[0] === "guest") fields.roles = [];
}

function facts(condition: Condition): InterpretResult {
  return { query: fillQueryDefaults({ intent: "facts", condition }), warnings: [] };
}

// Only resolve an explicitly requested compilation with one exact series
// reference. Never use a compilation as a substitute for an episode.
function compilationQuestion(text: string, data: ActiveData) {
  const request = /^(?:cine (?:apare|a aparut|a fost) in|who (?:appears|appeared|was) in) (?:the )?(?:compilatia |compilation )?(.+)$/.exec(text);
  if (!request) return;
  const title = request[1].replace(/^best of(?: ul)? (?:din |de la |of )?/, "").replace(/ best of$/, "");
  if (title === request[1]) return;
  const series = seriesIn(title, data).filter((s) => s.alias === title);
  if (series.length !== 1) return;
  const records = data.projects.filter((p) => p.parentId === series[0].id && isCompilation(p));
  if (records.length !== 1) return;
  return facts({ history: { projectId: records[0].id, scope: "self" } });
}

function sharedEpisode(text: string, data: ActiveData, question: string) {
  const who = /^(cu cine a fost|cine a fost cu|ce invitati au fost cu|who (?:was|appeared) with|which guests were with) (.+?) (?:in acelasi episod|in the same episode)(?: (?:din|la|of|on))? (.+)$/.exec(text);
  if (!who) return;
  const series = seriesIn(who[3], data).filter((p) => p.alias === who[3]);
  const names = namedTalents(who[2], data);
  if (series.length !== 1 || names.length !== 1) return;
  const projectId = series[0].id;
  const episodes = episodeIds(data, projectId);
  if (!data.projectTalents.some((c) => c.talentId === names[0].id && episodes.has(c.projectId))) {
    return refusal(question, "missing_episode");
  }
  const history: HistoryFilter = { projectId, scope: "descendants", types: ["episode"], status: "finished", withTalentId: names[0].id };
  if (/invitati|guests/.test(who[1])) history.roles = ["guest"];
  return facts({ history });
}

export function episodeQuestion(question: string, data: ActiveData): InterpretResult | undefined {
  const text = words(question);
  const episode = numberedEpisode(question, data);
  // A known series without exactly one such episode. Any other unresolved number goes to the model.
  if (episode === null && /^(?:cine|who)\b/.test(text) && seriesIn(text, data).length === 1) {
    return refusal(question, "clarify");
  }
  if (episode) {
    const subject = episode.rest.replace(/(?: (?:din|la|in|al|of|on|from|the))+$/, "");
    const guest = /^(?:cine (?:a fost invitat|au fost invitati|au fost invitatii)|who (?:was a guest|were the guests|guest starred))$/.test(subject);
    const host = /^(?:cine (?:a prezentat|a fost gazda|a moderat)|who (?:hosted|was the host))$/.test(subject);
    if (guest || host) return facts({ history: { projectId: episode.id, roles: guest ? ["guest"] : ["host", "co_host"] } });
    if (/^(?:cine (?:a aparut|a fost|a participat)|who (?:appeared|was))$/.test(subject)) {
      return facts({ history: { projectId: episode.id } });
    }
  }
  return compilationQuestion(text, data) ?? twoShows(text, data, question) ?? sharedEpisode(text, data, question);
}
