import { isCompilation } from "../../shared/appearance";
import type { ActiveData } from "../../shared/activeData";
import type { QueryInput } from "../../shared/query";
import { seriesIn, words } from "./interpretSeries";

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
  return matches.length === 1 ? { id: matches[0].id } : null;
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
