import { namedTalents } from "./interpretNames";
import { projectTree } from "../../engine/history";
import { isCompilation } from "../../shared/appearance";
import type { ActiveData } from "../../shared/activeData";
import type { InterpretAnswer } from "../../shared/api";
import type { HistoryFilter } from "../../shared/condition";
import { platformSchema } from "../../shared/enums";
import { fillQueryDefaults } from "../../shared/query";
import { hasWords, plain } from "./interpretEvidence";
import { refusal } from "./interpretScope";

export function episodeIds(data: ActiveData, projectId: string) {
  const descendants = projectTree(data.projects).descendants(projectId);
  return new Set(data.projects.filter((p) => p.type === "episode" && !isCompilation(p) &&
    descendants.has(p.id) && p.status === "finished").map((p) => p.id));
}

export function words(text: string) {
  return plain(text).replace(/&/g, " si ").replace(/[^a-z0-9#]+/g, " ").trim();
}

export function seriesIn(text: string, data: ActiveData) {
  return data.projects.flatMap((p) => {
    if (p.type !== "video_series") return [];
    const short = plain(p.title).split(/ \(| cu | podcast$| · /)[0];
    const alias = [p.title, short].map(words).find((name) => name.length >= 4 && hasWords(text, name));
    return alias ? [{ id: p.id, alias }] : [];
  });
}

// Prefer an exact show title. Only use a person's name when the catalogue
// actually lists that person as host, and keep ambiguous shows distinct.
export function resolveShow(reference: string, data: ActiveData) {
  const name = reference.replace(/^(?:la |in |on |pe )/, "")
    .replace(/^(?:ambele )?(?:podcastul|podcasturile|podcasturi|emisiunea|emisiunile|emisiuni) (?:lui |gazduite de )?/, "");
  const title = name.replace(/\band\b/g, "si");
  const titles = seriesIn(title, data).filter((s) => s.alias === title);
  if (titles.length) return titles.map((s) => s.id);
  const host = name.replace(/ (?:podcasts?|shows?)$/, "").replace(/ s$/, "").replace(/^lui /, "");
  const hosts = namedTalents(host, data);
  if (!hosts.length) return [];
  const ids = new Set(data.projectTalents.filter((c) => (c.role === "host" || c.role === "co_host") &&
    hosts.some((t) => t.id === c.talentId)).map((c) => c.projectId));
  return data.projects.filter((p) => p.type === "video_series" && ids.has(p.id)).map((p) => p.id);
}

// Only complete two-show questions qualify. Leave additional requirements,
// unknown names, alternatives and references to prior results to Interpret.
export function twoShows(text: string, data: ActiveData, question: string): InterpretAnswer | undefined {
  const subject = /^(cine (?:a fost invitat|au fost invitati|a aparut|a participat|a fost)) (?:(?:si|atat) )?(?:la|in) (.+)$/.exec(text)
    ?? /^(ce invitati au avut in comun|ce invitati comuni au avut) (.+)$/.exec(text)
    ?? /^(who (?:was a guest|has been a guest|appeared as a guest|(?:has )?appeared|was)|which guests (?:have )?appeared) on (?:both )?(.+)$/.exec(text);
  if (!subject) return;
  const guest = /invitati?|guests?/.test(subject[1]);
  const platform = / (?:si are|si e pe|and (?:is on|has)) (\w+)$/.exec(subject[2]);
  const network = platform && platformSchema.safeParse(platform[1]);
  const names = platform && network?.success ? subject[2].slice(0, platform.index) : subject[2];
  const year = / (dupa|after|inainte de|before) ((?:19|20)\d\d)$/.exec(names);
  const pair = year ? names.slice(0, year.index) : names;
  const period = !year ? {} : ["dupa", "after"].includes(year[1])
    ? { from: `${Number(year[2]) + 1}-01-01` } : { to: `${Number(year[2]) - 1}-12-31` };

  // A title such as Fain & Simplu contains the conjunction itself.
  // Accept a split only if both complete references resolve.
  const shows: string[] = [];
  for (const join of pair.matchAll(/ (?:cat )?(?:si|and) /g)) {
    const left = resolveShow(pair.slice(0, join.index), data);
    if (!left.length) continue;
    const right = resolveShow(pair.slice(join.index + join[0].length), data);
    if (!right.length) continue;
    if (shows.length || left.length !== 1 || right.length !== 1 || left[0] === right[0]) return refusal(question, "clarify");
    shows.push(left[0], right[0]);
  }
  if (!shows.length) return;
  if (shows.some((id) => !episodeIds(data, id).size)) {
    return refusal(question, "missing_episode");
  }
  const appearance = (projectId: string): HistoryFilter => ({
    projectId, scope: "descendants", types: ["episode"], status: "finished",
    ...(guest ? { roles: ["guest"] } : {}), ...period,
  });
  const query = fillQueryDefaults({ intent: "facts", platforms: network?.success ? [network.data] : [],
    condition: { and: shows.map((id) => ({ history: appearance(id) })) } });
  return { query, warnings: [] };
}
