import type { ProjectType } from "../shared/enums";
import type { DataIndex } from "./indexData";

/** A repeatable format from this Talent's realized credits only. */
export function ideaType(talentId: string, index: DataIndex): ProjectType {
  const counts = new Map<ProjectType, { count: number; latest: string }>();
  for (const id of index.projectsOf(talentId)) {
    const project = index.project(id);
    const type = project.type === "episode" ? "video_series" : project.type;
    const entry = counts.get(type) ?? { count: 0, latest: "" };
    entry.count++;
    if (project.startDate > entry.latest) entry.latest = project.startDate;
    counts.set(type, entry);
  }
  return [...counts].sort(([a, x], [b, y]) =>
    y.count - x.count || (x.latest !== y.latest ? (x.latest > y.latest ? -1 : 1) : a < b ? -1 : 1)
  )[0]?.[0] ?? "video_series";
}
