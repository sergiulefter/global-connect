import type { ActiveData } from "../../shared/activeData";
import type { InterpretAnswer } from "../../shared/api";
import type { Condition, HistoryFilter } from "../../shared/condition";
import { fillQueryDefaults } from "../../shared/query";
import { hasWords, plain, wordPattern } from "./interpretEvidence";
import { refusal } from "./interpretScope";

function words(text: string) {
  return plain(text).replace(/&/g, " si ").replace(/[^a-z0-9#]+/g, " ").trim();
}

function seriesIn(text: string, data: ActiveData) {
  return data.projects.flatMap((p) => {
    if (p.type !== "video_series") return [];
    const short = plain(p.title).split(/ \(| cu | podcast$| · /)[0];
    const alias = [p.title, short].map(words).find((name) => name.length >= 4 && hasWords(text, name));
    return alias ? [{ id: p.id, alias }] : [];
  });
}

// Read catalogue titles, never numbers inside an id, a date or a guest's name.
const number = /(?:\b(?:(?:s|season |sezonul )(\d+)\s*)?(?:episod(?:ul|ului|e)?|ep)\s*(?:nr |number )?#?\s*|#\s*)(\d+)\b/;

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
    if (p.type !== "episode" || p.parentId !== parent.id) return false;
    const candidate = number.exec(words(p.title));
    return candidate && Number(candidate[2]) === Number(marker[2]) && (!marker[1] || marker[1] === candidate[1]);
  });
  if (matches.length !== 1) return null;
  const rest = remaining.replace(wordPattern(parent.alias), " ").replace(/\s+/g, " ").trim();
  return { id: matches[0].id, rest };
}

function facts(condition: Condition): InterpretAnswer {
  return { query: fillQueryDefaults({ intent: "facts", condition }), warnings: [] };
}

const guests = (projectId: string): HistoryFilter => ({
  projectId, scope: "descendants", types: ["episode"], roles: ["guest"], status: "finished",
});

// Only complete questions qualify for a lookup. Additional filters and
// references to earlier results must go through the normal Interpret flow.
function byHosts(text: string, data: ActiveData, question: string) {
  const parts = /^cine (?:a fost invitat|au fost invitati) (?:(?:si|atat) )?la (.+?) (?:cat )?si la (.+)$/.exec(text)
    ?? /^who (?:was a guest|appeared as a guest) on (?:both )?(.+?) and (.+?)(?: s)? (?:shows|podcasts)$/.exec(text);
  if (!parts) return;
  const shows: string[] = [];
  for (const name of parts.slice(1)) {
    const hosts = data.talents.filter((t) => words(t.name) === name.replace(/ s$/, ""));
    if (hosts.length !== 1) return;
    const ids = data.projectTalents.filter((c) => c.talentId === hosts[0].id && c.role === "host").map((c) => c.projectId);
    const series = data.projects.filter((p) => p.type === "video_series" && ids.includes(p.id));
    if (series.length !== 1) return refusal(question, "clarify");
    const id = series[0].id;
    if (!data.projects.some((p) => p.type === "episode" && p.parentId === id)) return refusal(question, "missing_credits");
    shows.push(id);
  }
  if (shows[0] === shows[1]) return refusal(question, "clarify");
  return facts({ and: shows.map((id) => ({ history: guests(id) })) });
}

function sharedEpisode(text: string, data: ActiveData, question: string) {
  const who = /^(cu cine a fost|cine a fost cu|ce invitati au fost cu|who (?:was|appeared) with|which guests were with) (.+?) (?:in acelasi episod|in the same episode)(?: (?:din|la|of|on))? (.+)$/.exec(text);
  if (!who) return;
  const series = seriesIn(who[3], data).filter((p) => p.alias === who[3]);
  const names = data.talents.filter((t) => words(t.name) === who[2]);
  if (series.length !== 1 || names.length !== 1) return;
  const projectId = series[0].id;
  if (!data.projects.some((p) => p.type === "episode" && p.parentId === projectId)) return refusal(question, "missing_credits");
  const history: HistoryFilter = { projectId, scope: "descendants", types: ["episode"], status: "finished", withTalentId: names[0].id };
  if (/invitati|guests/.test(who[1])) history.roles = ["guest"];
  return facts({ history });
}

export function episodeQuestion(question: string, data: ActiveData, hasContext = false): InterpretAnswer | undefined {
  const text = words(question);
  const episode = numberedEpisode(question, data);
  if (episode === null && /^(?:cine|who)\b/.test(text)) {
    if (hasContext && !seriesIn(text, data).length) return;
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
  return byHosts(text, data, question) ?? sharedEpisode(text, data, question);
}
