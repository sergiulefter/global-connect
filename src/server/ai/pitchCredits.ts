import type { projectHistory } from "../../engine/history";
import type { ActiveData } from "../../shared/activeData";
import type { PitchBody } from "../../shared/api";
import type { Project } from "../../shared/records";
import type { PitchWords } from "./pitchWords";

const MAX_PROJECTS = 3;
const music = (type: string) => type === "song" || type === "music_video";
const vocal = (role: string) => role === "lead" || role === "featured";

/** Prioritize direct work between the Talents on this card, then relevant
 * examples. Keep one slot for individual experience when available. */
export function pitchCredits({ opportunity, query }: PitchBody, data: ActiveData,
  history: ReturnType<typeof projectHistory>, w: PitchWords, qualifying: ReadonlySet<string>) {
  const members = new Set(opportunity.members.map((m) => m.id));
  if (query.anchorType === "talent" && query.anchorId) members.add(query.anchorId);
  const target = query.projectType ?? (query.anchorType === "project" && query.anchorId
    ? w.record(data.projects, "Project", query.anchorId).type : null);
  const related = (project: Project) => target && (project.type === target ||
    (music(target) && music(project.type)) || (target === "video_series" && project.type === "episode"));
  const credits = new Map<string, ActiveData["projectTalents"]>();
  for (const credit of data.projectTalents) {
    if (!members.has(credit.talentId) || (query.anchorType === "project" && credit.projectId === query.anchorId)) continue;
    if (history.appearanceOnly(credit.projectId, credit.role)) continue;
    const rows = credits.get(credit.projectId) ?? [];
    rows.push(credit);
    credits.set(credit.projectId, rows);
  }
  const projects = [...credits].map(([id, rows]) => {
    const project = w.record(data.projects, "Project", id);
    const shared = rows.length > 1 && history.direct(id);
    const duet = shared && music(project.type) && rows.filter((r) => vocal(r.role)).length >= 2;
    const relevant = history.realized(id) && related(project);
    const priority = shared && relevant && duet ? 0 : shared && relevant ? 1 : shared ? 2 : relevant ? 3 : 4;
    return { project, rows, priority, shared, duet };
  }).sort((a, b) => a.priority - b.priority || b.project.startDate.localeCompare(a.project.startDate) ||
    a.project.id.localeCompare(b.project.id));

  // Filter first so a recording outside the requested period or role can
  // never displace qualifying work. Keep the highest-priority example and
  // reserve the second slot for a joint performance when one exists.
  let together = projects.filter(({ shared, project }) => shared && (!qualifying.size || qualifying.has(project.id)));
  if (query.resultType === "people" && query.anchorType === "talent" &&
      (qualifying.size || (!target && (query.collaboration === "worked_before" || query.profile === "music")))) {
    const recording = together.find(({ duet, project }) => duet && project.status === "finished");
    if (recording && recording !== together[0]) together = [together[0], recording];
  }

  // Describe a shared title only once, charging it to each participant.
  const used = new Map<string, number>();
  const sharedWork: string[] = [];
  let onlyPerformances = true;
  for (const { project, rows, duet } of together) {
    if (rows.some((r) => (used.get(r.talentId) ?? 0) >= MAX_PROJECTS - 1)) continue;
    onlyPerformances &&= duet;
    const roles = rows.map((r) => `${w.talent(r.talentId).name}: ${w.word("role", r.role)}`);
    sharedWork.push(`"${project.title}" (${w.word("projectType", project.type)}, ${roles.join(", ")})`);
    for (const row of rows) used.set(row.talentId, (used.get(row.talentId) ?? 0) + 1);
  }

  const individual = (talentId: string, evidence = new Set<string>()) => {
    const limit = MAX_PROJECTS - (used.get(talentId) ?? 0);
    const selected: string[] = [];
    const lineups = new Set<string>();
    // A person's own Role matters. For a musical pairing, a recent crew
    // credit should not push the only example of their singing out of view.
    const examples = projects.flatMap(({ project, rows, shared }) => {
      const own = rows.find((r) => r.talentId === talentId);
      if (shared || !own) return [];
      const requested = query.roles.length ? query.roles.includes(own.role)
        : ((target && music(target)) || query.pairHistory?.some((rule) => rule.kind === "performance"))
          && music(project.type) && vocal(own.role);
      const priority = !history.realized(project.id) ? 6 : evidence.has(project.id) ? 0
        : requested && related(project) ? 1 : requested ? 2 : related(project) ? 3 : history.lineup(project.id) ? 5 : 4;
      return [{ project, own, priority }];
    });
    for (const { project, own } of examples.sort((a, b) => a.priority - b.priority)) {
      const lineup = history.lineup(project.id);
      if (lineup) {
        const root = [...history.ancestors(project.id)].at(-1) ?? project.id;
        if (lineups.has(root)) continue;
        lineups.add(root);
      }
      const planned = history.realized(project.id) ? "" : "planned, has not happened yet: ";
      const kind = planned + w.word("projectType", project.type);
      selected.push(`"${project.title}" (${kind}, ${w.word("role", own.role)}${lineup ? ", lineup only" : ""})`);
      if (selected.length === limit) break;
    }
    return w.listed(selected);
  };
  return { individual, sharedWork, performanceBrief: qualifying.size > 0 && sharedWork.length > 0 && onlyPerformances };
}
