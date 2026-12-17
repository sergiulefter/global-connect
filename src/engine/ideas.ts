import type { ProjectType } from "../shared/enums";
import { resolvedIdeaType, type IdeaFormat } from "../shared/opportunity";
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
function ideaFormats(talentId: string, index: DataIndex): IdeaFormat[] {
  const direct = new Map<ProjectType, IdeaFormat>();
  const lineups = new Map<ProjectType, IdeaFormat>();
  const credits = [...index.projectsOf(talentId)].map(index.project).sort((a, b) =>
    compare(b.startDate, a.startDate) || compare(a.id, b.id));
  const seen = new Set<string>();
  for (const project of credits) {
    // Brands in the catalogue are fictional. Keep campaigns available by
    // explicit request without presenting them as creative experience.
    if (project.type === "brand_campaign") continue;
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
  ].slice(0, 2);
}

export function automaticIdea(talentId: string, index: DataIndex) {
  const formats = ideaFormats(talentId, index);
  return { type: resolvedIdeaType(formats), formats };
}

/** Keep the format-only lookup available for catalogue audits. */
export function ideaType(talentId: string, index: DataIndex): ProjectType {
  return automaticIdea(talentId, index).type;
}
