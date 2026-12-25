import type { Recording } from "../shared/opportunity";
import { creditSources } from "./conditions";
import type { DataIndex } from "./indexData";
import reviews from "./writingCredits.json";

// Editorial annotations apply only while the reviewed text and its source
// are both present in Active Data. Never infer authorship from a Skill,
// a production credit or a mention in another part of the description.
const bySource = new Map(reviews.map(row => [row.source, row]));

export function recording(projectId: string, index: DataIndex): Recording | undefined {
  const project = index.project(projectId);
  if (!index.history.realized(projectId) || (project.type !== "song" && project.type !== "music_video")) return;
  const sources = creditSources(project.source);
  const review = sources.map(source => bySource.get(source)).find(row => row?.description === project.description);
  const performers = [...index.talentsOn(projectId)].filter(id => {
    const role = index.creditRole(projectId, id);
    return role === "lead" || role === "featured";
  }).sort((a, b) => Number(index.creditRole(projectId, a) === "featured") -
    Number(index.creditRole(projectId, b) === "featured") || a.localeCompare(b));
  return {
    projectId, startDate: project.startDate, sources, performers,
    music: [...review?.music ?? []], lyrics: [...review?.lyrics ?? []], writing: [...review?.writing ?? []],
  };
}
