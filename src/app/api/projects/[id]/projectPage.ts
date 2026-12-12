import type { ActiveData } from "@/shared/activeData";
import type { ProjectPage } from "@/shared/pages";
import { byName, inPlatformOrder, linked, newestFirst, projectItem, roleOrder } from "../../pageParts";

// GET /api/projects/{id} (docs/01-architecture/api.md). The parent, the
// children and the people are found in Active Data when the page is asked
// for (data-model.md, "Derived, never stored").

/** @returns The page, or null when no Project has this id. */
export function buildProjectPage(id: string, data: ActiveData): ProjectPage | null {
  const project = data.projects.find((p) => p.id === id);
  if (project === undefined) return null;

  const parent = data.projects.find((p) => p.id === project.parentId);
  const brand = data.brands.find((b) => b.id === project.brandId);
  const its = <T extends { projectId: string }>(rows: T[]) => rows.filter((row) => row.projectId === id);

  return {
    ...project,
    parent: parent === undefined ? null : { id: parent.id, title: parent.title },
    children: data.projects.filter((p) => p.parentId === id).sort(newestFirst).map(projectItem),
    brand: brand === undefined ? null : { id: brand.id, name: brand.name },
    genres: linked(data.genres, its(data.projectGenres).map((l) => l.genreId)),
    audienceSegments: linked(data.audienceSegments, its(data.projectAudiences).map((l) => l.segmentId)),
    platforms: inPlatformOrder(its(data.projectPlatforms).map((l) => l.platform)),
    requiredSkills: linked(data.skills, its(data.projectSkills).map((l) => l.skillId)),
    openRoles: its(data.projectRoles)
      .map(({ role, count }) => ({ role, count }))
      .sort((a, b) => roleOrder(a.role) - roleOrder(b.role)),
    talents: its(data.projectTalents)
      .flatMap((l) => {
        const talent = data.talents.find((t) => t.id === l.talentId);
        return talent === undefined ? [] : [{ id: talent.id, name: talent.name, role: l.role, isExternal: talent.isExternal }];
      })
      .sort((a, b) => roleOrder(a.role) - roleOrder(b.role) || byName(a, b)),
  };
}
