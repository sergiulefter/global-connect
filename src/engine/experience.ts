import type { ProjectType } from "../shared/enums";
import type { DataIndex } from "./indexData";

// The `experience` rule of docs/01-architecture/engine.md, step 4.

/**
 * Whether a Talent has at least one Project of that type. A Project with a
 * Parent Project also counts as a Project of the parent's type: guests are
 * listed on the episodes of a series and acts on the editions of a festival,
 * even without a credit on the parent. The Anchor Project does not count, and a child of the
 * Anchor Project is treated as the Anchor Project: experience is what the
 * Talent did elsewhere.
 */
export function hasExperience(
  talentId: string,
  projectType: ProjectType,
  anchorProjectId: string | null,
  index: DataIndex,
): boolean {
  for (const projectId of index.projectsOf(talentId)) {
    if (index.history.compilation(projectId)) continue;
    const project = index.project(projectId);
    if (anchorProjectId !== null && (project.id === anchorProjectId || index.history.ancestors(project.id).has(anchorProjectId))) {
      continue;
    }
    if (project.type === projectType) return true;
    for (const id of index.history.ancestors(project.id)) {
      if (index.history.realized(id) && index.project(id).type === projectType) return true;
    }
  }
  return false;
}
