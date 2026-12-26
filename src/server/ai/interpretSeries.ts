import type { ActiveData } from "../../shared/activeData";
import { hasWords, plain } from "./interpretEvidence";

export function words(text: string) {
  return plain(text).replace(/&/g, " si ").replace(/[^a-z0-9#]+/g, " ").trim();
}

export function seriesIn(text: string, data: ActiveData) {
  return data.projects.flatMap((p) => {
    if (p.type !== "video_series") return [];
    const short = plain(p.title).split(/ \(| cu | podcast$| · /)[0];
    const names = [p.title, short].map(words).filter(name => name.length >= 4);
    // Initials in a show title can be written with or without stops.
    if (/^(?:[a-z]\.){3,}/.test(plain(p.title))) names.push(...[p.title, short].map(name => words(name.replaceAll(".", ""))));
    const alias = names.find(name => hasWords(text, name));
    return alias ? [{ id: p.id, alias }] : [];
  });
}
