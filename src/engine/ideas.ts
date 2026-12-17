import type { ProjectType } from "../shared/enums";
import { resolvedIdeaType, type IdeaFormat } from "../shared/opportunity";
import { outsideMusic } from "../shared/query";
import type { DataIndex } from "./indexData";

// Only group repeated appearances. A song and a related music video
// still provide independent evidence for their respective formats.
function family(id: string, index: DataIndex) {
  const ancestors = [...index.history.ancestors(id)];
  if (index.history.lineup(id)) {
    return ancestors.findLast((parent) => {
      const type = index.project(parent).type;
      return type === "festival" || type === "live_show";
    }) ?? id;
  }
  const { type } = index.project(id);
  if (type !== "episode" && type !== "video_series") return id;
  return ancestors.findLast((parent) => index.project(parent).type === "video_series") ?? id;
}

function compare(a: string, b: string) {
  return a === b ? 0 : a < b ? -1 : 1;
}

/** One vote per series or lineup family, represented by the Talent's
 * latest actual credit. Keep direct and lineup evidence separate. */
function ideaFormats(talentId: string, index: DataIndex, nonMusic = false): IdeaFormat[] {
  const direct = new Map<ProjectType, IdeaFormat>();
  const lineups = new Map<ProjectType, IdeaFormat>();
  const credits = [...index.projectsOf(talentId)].map(index.project).sort((a, b) =>
    compare(b.startDate, a.startDate) || compare(a.id, b.id));
  const seen = new Set<string>();
  for (const project of credits) {
    // Brands in the catalogue are fictional. Keep campaigns available by
    // explicit request without presenting them as creative experience.
    if (index.history.compilation(project.id)) continue;
    if (project.type === "brand_campaign" || (nonMusic && !outsideMusic(project.type))) continue;
    const { id, startDate } = project;
    const lineup = index.history.lineup(id);
    const key = `${lineup}:${family(id, index)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const type = project.type === "episode" ? "video_series" : project.type;
    const formats = lineup ? lineups : direct;
    const previous = formats.get(type);
    if (previous) previous.count++;
    else formats.set(type, { type, lineup, count: 1, projectId: id, startDate, role: index.creditRole(id, talentId)! });
  }
  const byEvidence = (a: IdeaFormat, b: IdeaFormat) =>
    b.count - a.count || compare(b.startDate, a.startDate) || compare(a.type, b.type);
  return [
    ...[...direct.values()].sort(byEvidence),
    ...[...lineups.values()].filter((item) => !direct.has(item.type)).sort(byEvidence),
  ];
}

// Only compare like evidence. One prolific artist must not outvote
// two partners with shorter catalogues. Sort ids before summing shares.
export function groupIdea(ids: string[], index: DataIndex, nonMusic = false) {
  type Support = NonNullable<IdeaFormat["supporters"]>[number];
  const votes = new Map<ProjectType, { supporters: Support[]; share: number }>();
  for (const talentId of [...ids].sort()) {
    const choices = ideaFormats(talentId, index, nonMusic);
    for (const { type, ...credit } of choices) {
      const current = votes.get(type);
      if (current && !current.supporters[0].lineup && credit.lineup) continue;
      const vote = current && current.supporters[0].lineup === credit.lineup ? current : { supporters: [], share: 0 };
      vote.supporters.push({ ...credit, talentId });
      const total = choices.reduce((n, c) => n + (c.lineup === credit.lineup ? c.count : 0), 0);
      vote.share += credit.count / total;
      votes.set(type, vote);
    }
  }
  const formats = [...votes].map(([type, { supporters }]) => {
    supporters.sort((a, b) => compare(b.startDate, a.startDate) || compare(a.projectId, b.projectId));
    const { projectId, startDate, role, lineup } = supporters[0];
    return { type, projectId, startDate, role, lineup, count: supporters.length, supporters };
  }).sort((a, b) => Number(a.lineup) - Number(b.lineup) || b.count - a.count ||
    votes.get(b.type)!.share - votes.get(a.type)!.share ||
    compare(b.startDate, a.startDate) || compare(a.type, b.type)).slice(0, 2);
  return { type: resolvedIdeaType(formats), formats };
}

export function automaticIdea(talentId: string, index: DataIndex) {
  const formats = ideaFormats(talentId, index).slice(0, 2);
  return { type: resolvedIdeaType(formats), formats };
}

/** Keep the format-only lookup available for catalogue audits. */
export function ideaType(talentId: string, index: DataIndex): ProjectType {
  return automaticIdea(talentId, index).type;
}
