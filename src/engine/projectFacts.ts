import { filmCastRoles } from "../shared/enums";
import type { ProjectCredit, ProjectFacts } from "../shared/opportunity";
import type { ProjectFactRequest } from "../shared/query";
import { creditSources, inWindow } from "./conditions";
import { recording } from "./recording";
import { connectionPath } from "./connection";
import type { DataIndex } from "./indexData";

export function projectCredit(projectId: string, ids: string[], index: DataIndex): ProjectCredit {
  const { type, startDate, source } = index.project(projectId);
  const participants = ids.map((talentId) => ({ talentId, role: index.creditRole(projectId, talentId)! }));
  const appearanceOnly = index.history.appearanceOnly(projectId, participants[0].role);
  return { projectId, type, startDate, participants, sources: creditSources(source),
    lineup: index.history.lineup(projectId), ...(appearanceOnly && { appearanceOnly }) };
}

function recordingKeys(row: ProjectCredit, index: DataIndex) {
  const keys = [row.projectId];
  const parent = index.project(row.projectId).parentId;
  if (parent && index.project(parent).type === "song") keys.push(parent);
  for (const source of row.sources) {
    const url = new URL(source);
    const host = url.hostname.replace(/^(www|m)\./, "");
    const id = host === "youtu.be" ? url.pathname.slice(1)
      : host === "youtube.com" && url.pathname === "/watch" ? url.searchParams.get("v") : null;
    if (id) keys.push("youtube:" + id);
  }
  return keys;
}

// Prefer a credited song over a video of the same recording. Never merge by title.
function recordings(rows: ProjectCredit[], index: DataIndex) {
  // A video can connect a song parent to another upload of that video.
  // Build all equivalences before choosing a representative in each group.
  const parent = new Map<string, string>();
  function root(key: string) {
    while (parent.has(key)) key = parent.get(key)!;
    return key;
  }
  for (const row of rows) {
    const group = root(row.projectId);
    for (const key of recordingKeys(row, index)) {
      const other = root(key);
      if (group !== other) parent.set(other, group);
    }
  }
  const representatives = new Map<string, ProjectCredit>();
  for (const row of rows) {
    const group = root(row.projectId);
    const previous = representatives.get(group);
    if (!previous || (previous.type !== "song" && row.type === "song")) representatives.set(group, row);
  }
  const kept = new Set([...representatives.values()].map((row) => row.projectId));
  return rows.filter((row) => kept.has(row.projectId));
}

export function projectFacts(request: ProjectFactRequest, index: DataIndex): ProjectFacts {
  const result: ProjectFacts = { credits: [], archive: [], lineups: [] };
  if (request.kind === "recording") {
    const row = recording(request.projectId, index);
    return row ? { ...result, recording: row } : result;
  }
  const { talentId: a, withTalentId: b, kind, guestOnly } = request;
  const ids = b ? [a, b] : [a];
  const shared = b && new Set(index.sharedProjects(a, b));
  const keys = [...index.projectsOf(a)].filter((id) => inWindow(id, request, index))
    .sort((x, y) => index.project(y).startDate.localeCompare(index.project(x).startDate) || x.localeCompare(y));
  for (const id of keys) {
    if (b && !index.creditRole(id, b)) continue;
    const row = projectCredit(id, ids, index);
    if (row.appearanceOnly) {
      if (!b && (kind === "projects" || kind === "episodes") && (!guestOnly || row.participants[0].role === "guest")) {
        result.archive.push(row);
      }
      continue;
    }
    if (kind === "songs" && ((row.type !== "song" && row.type !== "music_video") ||
        row.participants.some((p) => p.role !== "lead" && p.role !== "featured"))) continue;
    if (kind === "videos" && row.type !== "music_video") continue;
    if (kind === "episodes" && (row.type !== "episode" ||
        (guestOnly && row.participants.some((p) => p.role !== "guest")))) continue;
    if (kind === "films" && (row.type !== "film" ||
        (request.castOnly && row.participants.some((p) => !filmCastRoles.includes(p.role))))) continue;
    if (kind === "festivals" && row.type !== "festival") continue;
    if (b && row.lineup) result.lineups.push(row);
    else if (!b || (shared && shared.has(id))) result.credits.push(row);
  }
  if (kind === "songs") result.credits = recordings(result.credits, index);
  if (kind === "relationship" && b && !result.credits.length) {
    const { viaTalentId, projectIds } = connectionPath(a, b, index);
    if (viaTalentId) {
      result.via = { talentId: viaTalentId, credits: [
        projectCredit(projectIds[0], [a, viaTalentId], index),
        projectCredit(projectIds[1], [viaTalentId, b], index),
      ] };
    }
  }
  return result;
}
