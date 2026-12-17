import { projectHistory } from "@/engine/history";
import type { ActiveData } from "@/shared/activeData";
import type { TalentPage } from "@/shared/pages";
import type { Proposal, ProposalValues } from "@/shared/proposal";
import { byName, countOf, earliestFirst, inPlatformOrder, inRoleOrder, linked, newestFirst, projectItem } from "../../pageParts";

// GET /api/talents/{id} (docs/01-architecture/api.md). Only the Talent's
// own row is read as it is; the Project history, the collaborators and the
// Brands worked with are calculated here from Active Data
// (data-model.md, "Derived, never stored").

/** Whether a Proposal names this Talent: as its target, or among the values it holds. */
function names(proposal: Proposal, talentId: string): boolean {
  const inValues = (values: ProposalValues | null) =>
    values !== null &&
    (values.talentId === talentId ||
      values.talentAId === talentId ||
      values.talentBId === talentId ||
      (Array.isArray(values.talents) && values.talents.some((t: { talentId?: unknown }) => t?.talentId === talentId)));
  return (proposal.entity === "talent" && proposal.recordId === talentId) || inValues(proposal.before) || inValues(proposal.after);
}

/**
 * @param pending The pending Proposals, newest first, read in the same snapshot as `data`.
 * @returns The page, or null when no Talent has this id.
 */
export function buildTalentPage(id: string, data: ActiveData, pending: Proposal[], today = "9999-12-31"): TalentPage | null {
  const talent = data.talents.find((t) => t.id === id);
  const division = data.divisions.find((d) => d.id === talent?.divisionId);
  if (talent === undefined || division === undefined) return null;

  const link = (talentId: string) => ({ id: talentId, name: data.talents.find((t) => t.id === talentId)?.name ?? talentId });
  const brandOf = (brandId: string | null) => data.brands.find((b) => b.id === brandId);
  /** The Brand with its Brand Category, or nothing when either is missing. */
  const withCategory = (brand: ActiveData["brands"][number] | undefined) => {
    const category = data.brandCategories.find((c) => c.id === brand?.categoryId);
    return brand === undefined || category === undefined ? [] : [{ id: brand.id, name: brand.name, categoryId: brand.categoryId, category }];
  };
  const mine = <T extends { talentId: string }>(rows: T[]) => rows.filter((row) => row.talentId === id);

  const roleOn = new Map(mine(data.projectTalents).map((l) => [l.projectId, l.role]));
  const history = data.projects.filter((p) => roleOn.has(p.id));
  const credits = projectHistory(data.projects, today);
  const othersOn = (projectId: string) => credits.appearanceOnly(projectId, roleOn.get(projectId)!) ? [] :
    data.projectTalents.filter((l) => l.projectId === projectId && l.talentId !== id &&
      !credits.appearanceOnly(projectId, l.role)).map((l) => l.talentId);

  const brandProjects = countOf(history.filter((p) => credits.realized(p.id)).flatMap((p) => (p.brandId === null ? [] : [p.brandId])));
  const shared = countOf(history.filter((p) => credits.direct(p.id)).flatMap((p) => othersOn(p.id)));

  return {
    ...talent,
    division,
    genres: linked(data.genres, mine(data.talentGenres).map((l) => l.genreId)),
    audienceSegments: linked(data.audienceSegments, mine(data.talentAudiences).map((l) => l.segmentId)),
    skills: linked(data.skills, mine(data.talentSkills).map((l) => l.skillId)),
    roles: inRoleOrder(mine(data.talentRoles).map((l) => l.role)),
    platforms: inPlatformOrder(mine(data.talentPlatforms).map((l) => l.platform)),
    projects: [...history].sort(newestFirst).map((p) => {
      const brand = brandOf(p.brandId);
      const appearanceOnly = credits.appearanceOnly(p.id, roleOn.get(p.id)!);
      return {
        ...projectItem(p),
        parentId: p.parentId,
        ...(appearanceOnly && { appearanceOnly }),
        ...(credits.lineup(p.id) && { lineup: true }),
        role: roleOn.get(p.id)!,
        brand: brand === undefined ? null : { id: brand.id, name: brand.name },
        otherTalents: othersOn(p.id).map(link).sort(byName),
      };
    }),
    brandsWorkedWith: data.brands
      .filter((b) => brandProjects.has(b.id))
      .flatMap(withCategory)
      .map((b) => ({ ...b, projectCount: brandProjects.get(b.id)! }))
      .sort((a, b) => b.projectCount - a.projectCount || byName(a, b)),
    collaborators: [...shared]
      .map(([talentId, sharedProjectCount]) => ({ ...link(talentId), sharedProjectCount }))
      .sort((a, b) => b.sharedProjectCount - a.sharedProjectCount || byName(a, b)),
    exclusivities: mine(data.exclusivities)
      .flatMap((e) =>
        withCategory(brandOf(e.brandId)).map((brand) => ({ id: e.id, brand, startDate: e.startDate, endDate: e.endDate, source: e.source, updatedAt: e.updatedAt })),
      )
      .sort(earliestFirst),
    restrictions: data.restrictions
      .filter((r) => r.talentAId === id || r.talentBId === id)
      .map((r) => ({ id: r.id, talent: link(r.talentAId === id ? r.talentBId : r.talentAId), reason: r.reason, source: r.source, updatedAt: r.updatedAt }))
      .sort((a, b) => byName(a.talent, b.talent)),
    unavailability: mine(data.unavailability)
      .map((u) => ({ id: u.id, startDate: u.startDate, endDate: u.endDate, reason: u.reason, source: u.source, updatedAt: u.updatedAt }))
      .sort(earliestFirst),
    pendingProposals: pending.filter((proposal) => names(proposal, id)),
  };
}
