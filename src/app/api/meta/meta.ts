import type { StoreContent } from "@/server/db/readStore";
import type { Meta } from "@/shared/api";
import { EXTERNAL_DIVISION_ID } from "@/shared/records";

/**
 * By id, with the Division of the External Talents last. The Interface gives
 * sectors and colours in this order, so it must not move when a row does.
 */
function inMetaOrder<T extends { id: string }>(divisions: T[]): T[] {
  const byId = [...divisions].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return [...byId.filter((d) => d.id !== EXTERNAL_DIVISION_ID), ...byId.filter((d) => d.id === EXTERNAL_DIVISION_ID)];
}

/** The answer of `GET /api/meta`: the lists the filters and the Anchor select need, and nothing more. */
export function buildMeta({ data, dataVersion, pendingProposalCount }: StoreContent): Meta {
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
    projects: data.projects.map(({ id, title, type, parentId }) => ({ id, title, type, parentId })),
    brands: data.brands.map(({ id, name, categoryId }) => ({ id, name, categoryId })),
    divisions: inMetaOrder(data.divisions),
    genres: data.genres,
    skills: data.skills,
    brandCategories: data.brandCategories,
    audienceSegments: data.audienceSegments,
    pendingProposalCount,
  };
}
