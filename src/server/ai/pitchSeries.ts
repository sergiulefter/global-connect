import { projectHistory } from "../../engine/history";
import type { ActiveData } from "../../shared/activeData";
import type { Pitch, PitchBody } from "../../shared/api";
import { hasWords, plain } from "./interpretEvidence";

// Do this before shortening the format roster for the model. The Talent
// Anchor is a participant even when only the other Talent is a card member.
export function unavailableSeries({ opportunity, query }: PitchBody, data: ActiveData, today: string) {
  const cast = new Set(opportunity.members.map((m) => m.id));
  if (query.anchorType === "talent" && query.anchorId) cast.add(query.anchorId);
  const history = projectHistory(data.projects, today);
  const visited = new Set<string>();
  for (const c of data.projectTalents) {
    if (!cast.has(c.talentId) || !history.pastAppearance(c.projectId, c.role)) continue;
    visited.add(c.projectId);
    for (const id of history.ancestors(c.projectId)) visited.add(id);
  }
  const anchor = query.anchorType === "project" ? query.anchorId : null;
  return new Map(data.projects.filter((p) => p.id !== anchor && p.type === "video_series" &&
    !p.returningGuests && visited.has(p.id))
    .map((p) => [p.id, p.title]));
}

export function proposesReturn(draft: Pitch, blocked: ReadonlyMap<string, string>) {
  const text = plain(draft.text);
  for (const title of blocked.values()) {
    const name = plain(title).split(" (")[0];
    if (hasWords(plain(draft.title), name)) return true;
    if (text.split(/[.!?]/).some((sentence) => hasWords(sentence, name) &&
        /\b(?:episod(?:ul)?|episode|editie|edition|invita|revin|return|join|appear on)\b/.test(sentence))) return true;
  }
  return false;
}
