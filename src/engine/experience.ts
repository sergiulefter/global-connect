import type { ProjectType } from "../shared/enums";
import type { DataIndex } from "./indexData";

// The `experience` rule of docs/01-architecture/engine.md, step 4.

/**
 * Most recent qualifying realized Project of `projectType` for `talentId`
 * (ties to the smallest id), or null when none qualifies. A Project with a
 * Parent Project also counts as a Project of the parent's type: guests are
 * listed on the episodes of a series and acts on the editions of a festival,
 * even without a credit on the parent. The Anchor Project and its subtree do
 * not count: experience is what the Talent did elsewhere.
 */
export function experienceExample(
  talentId: string,
  projectType: ProjectType,
  anchorProjectId: string | null,
  index: DataIndex,
): string | null {
  let bestId: string | null = null;
  let bestDate = "";
  for (const projectId of index.projectsOf(talentId)) {
    if (index.history.compilation(projectId)) continue;
    const project = index.project(projectId);
    if (anchorProjectId !== null && (project.id === anchorProjectId || index.history.ancestors(project.id).has(anchorProjectId))) {
      continue;
    }
    let qualifies = project.type === projectType;
    if (!qualifies) {
      for (const id of index.history.ancestors(project.id)) {
        if (index.history.realized(id) && index.project(id).type === projectType) {
          qualifies = true;
          break;
        }
      }
    }
    if (!qualifies) continue;
    const date = project.startDate ?? "";
    if (bestId === null || date > bestDate || (date === bestDate && project.id < bestId)) {
      bestId = project.id;
      bestDate = date;
    }
  }
  return bestId;
}

/** Whether a Talent has at least one qualifying realized Project of that type. */
export function hasExperience(
  talentId: string,
  projectType: ProjectType,
  anchorProjectId: string | null,
  index: DataIndex,
): boolean {
  return experienceExample(talentId, projectType, anchorProjectId, index) !== null;
}
