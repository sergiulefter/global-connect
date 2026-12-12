import type { ProjectType } from "../shared/enums";
import type { DataIndex } from "./indexData";

// The `experience` rule of docs/01-architecture/engine.md, step 4.

/**
 * Whether a Talent has at least one Project of that type. A Project with a
 * Parent Project also counts as a Project of the parent's type: guests are
 * listed on the episodes of a series and acts on the editions of a festival,
 * never on the parent. The Anchor Project does not count, and a child of the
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
    const project = index.project(projectId);
    if (anchorProjectId !== null && (project.id === anchorProjectId || project.parentId === anchorProjectId)) {
      continue;
    }
    const parentType = project.parentId === null ? null : index.project(project.parentId).type;
    if (project.type === projectType || parentType === projectType) return true;
  }
  return false;
}
