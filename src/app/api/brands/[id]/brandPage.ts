import type { ActiveData } from "@/shared/activeData";
import type { BrandPage } from "@/shared/pages";
import { byName, countOf, earliestFirst, linked, newestFirst, projectItem } from "../../pageParts";

// GET /api/brands/{id} (docs/01-architecture/api.md). A Brand's campaigns
// are the Projects whose Brand it is; its people are everyone on them. Both
// are found in Active Data when the page is asked for.

/** @returns The page, or null when no Brand has this id. */
export function buildBrandPage(id: string, data: ActiveData): BrandPage | null {
  const brand = data.brands.find((b) => b.id === id);
  const category = data.brandCategories.find((c) => c.id === brand?.categoryId);
  if (brand === undefined || category === undefined) return null;

  const campaigns = data.projects.filter((p) => p.brandId === id);
  const campaignIds = new Set(campaigns.map((p) => p.id));
  const onCampaigns = countOf(data.projectTalents.filter((l) => campaignIds.has(l.projectId)).map((l) => l.talentId));
  const link = (talentId: string) => ({ id: talentId, name: data.talents.find((t) => t.id === talentId)?.name ?? talentId });

  return {
    ...brand,
    category,
    audienceSegments: linked(data.audienceSegments, data.brandAudiences.filter((l) => l.brandId === id).map((l) => l.segmentId)),
    projects: [...campaigns].sort(newestFirst).map(projectItem),
    talents: [...onCampaigns]
      .map(([talentId, projectCount]) => ({ ...link(talentId), projectCount }))
      .sort((a, b) => b.projectCount - a.projectCount || byName(a, b)),
    exclusivities: data.exclusivities
      .filter((e) => e.brandId === id)
      .map((e) => ({ id: e.id, talent: link(e.talentId), startDate: e.startDate, endDate: e.endDate, source: e.source, updatedAt: e.updatedAt }))
      .sort(earliestFirst),
  };
}
