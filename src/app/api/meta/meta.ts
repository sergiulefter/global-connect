import type { MetaContent } from "@/server/db/readMeta";
import type { Meta } from "@/shared/api";
import { EXTERNAL_DIVISION_ID } from "@/shared/records";

/**
 * By id, with the Division of the External Talents last. The Interface gives
 * longitude bands and colours in this order, so it must not move when a row does.
 */
function inMetaOrder<T extends { id: string }>(divisions: T[]): T[] {
  const byId = [...divisions].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return [...byId.filter((d) => d.id !== EXTERNAL_DIVISION_ID), ...byId.filter((d) => d.id === EXTERNAL_DIVISION_ID)];
}

/** The answer of `GET /api/meta`: the filters, Anchor select and Globe. */
export function buildMeta({ data, dataVersion, pendingProposalCount }: MetaContent): Meta {
  const participants = new Map<string, string[]>();
  for (const { projectId, talentId } of data.projectTalents) {
    const ids = participants.get(projectId) ?? [];
    ids.push(talentId);
    participants.set(projectId, ids);
  }
  return {
    dataVersion,
    talents: data.talents.map(({ id, name, type, divisionId, isExternal, reach }) => ({
      id,
      name,
      type,
      divisionId,
      isExternal,
      reach,
    })),
    projects: data.projects.map(({ id, title, type, parentId, brandId }) => ({
      id, title, type, parentId, brandId, talentIds: participants.get(id) ?? [],
    })),
    brands: data.brands.map(({ id, name, categoryId }) => ({ id, name, categoryId })),
    divisions: inMetaOrder(data.divisions),
    genres: data.genres,
    skills: data.skills,
    brandCategories: data.brandCategories,
    audienceSegments: data.audienceSegments,
    pendingProposalCount,
  };
}
