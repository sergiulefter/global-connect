import type { ProjectType } from "../shared/enums";
import type { DataIndex } from "./indexData";

// The `experience` rule of docs/01-architecture/engine.md, step 4.

/**
 * Whether a Talent has at least one Project of that type. An episode also
 * counts as a Project of its Parent Project's type: guests are listed on
 * episodes, never on the series. The Anchor Project and its episodes do not
 * count: experience is what the Talent did elsewhere.
 */
export function hasExperience(
  talentId: string,
  projectType: ProjectType,
  anchorProjectId: string | null,
  index: DataIndex,
): boolean {
  for (const projectId of index.projectsOf(talentId)) {
    if (projectId === anchorProjectId) continue;
    const project = index.project(projectId);
    const parent =
      project.type === "episode" && project.parentId !== null ? index.project(project.parentId) : null;
    if (parent !== null && parent.id === anchorProjectId) continue;
    if (project.type === projectType || parent?.type === projectType) return true;
  }
  return false;
}
