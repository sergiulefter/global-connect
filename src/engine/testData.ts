import { activeDataSchema, type ActiveData } from "../shared/activeData";
import type { Platform, ProjectStatus, ProjectType, Role, TalentType } from "../shared/enums";
import type { Talent } from "../shared/records";

// A short way to write Active Data in tests. Links are written on the Talent
// or the Project they belong to and spread into the link tables. The result
// is checked against the Active Data schema, so a test never runs on data
// the Store could not hold.

const STAMP = { source: "test", updatedAt: "2026-12-01T00:00:00Z" };

export type TestTalent = {
  id: string;
  type?: TalentType;
  divisionId?: string;
  isExternal?: boolean;
  reach?: number | null;
  fee?: number | null;
  energyLevel?: Talent["energyLevel"];
  communicationStyle?: Talent["communicationStyle"];
  genres?: string[];
  segments?: string[];
  skills?: string[];
  roles?: Role[];
  platforms?: Platform[];
  /** Periods in which the Talent cannot work, as [startDate, endDate]. */
  unavailable?: [string, string][];
  /** Exclusivities, as [brandId, startDate, endDate]. */
  exclusive?: [string, string, string][];
};

export type TestProject = {
  id: string;
  type?: ProjectType;
  status?: ProjectStatus;
  parentId?: string | null;
  startDate?: string;
  brandId?: string | null;
  budget?: number | null;
  returningGuests?: boolean;
  genres?: string[];
  segments?: string[];
  platforms?: Platform[];
  /** The Skills the Project needs. */
  skills?: string[];
  /** Open Roles, as [role, count]. */
  openRoles?: [Role, number][];
  /** The Talents on the Project: an id (Role guest) or [id, role]. */
  talents?: (string | [string, Role])[];
};

export type TestBrand = { id: string; categoryId?: string; segments?: string[] };

export type TestData = {
  talents?: TestTalent[];
  projects?: TestProject[];
  brands?: TestBrand[];
  /** Pairs of Talent ids, in any order. */
  restrictions?: [string, string][];
};

const named = (ids: Iterable<string>) =>
  [...new Set(ids)].sort().map((id) => ({ id, nameRo: id, nameEn: id }));

export function testData(input: TestData): ActiveData {
  const talents = input.talents ?? [];
  const projects = input.projects ?? [];
  const brands = input.brands ?? [];
  const divisionOf = (t: TestTalent) => t.divisionId ?? "div_a";
  const categoryOf = (b: TestBrand) => b.categoryId ?? "cat_a";
  const segmentIds = [...talents, ...projects, ...brands].flatMap((x) => x.segments ?? []);

  const data: ActiveData = {
    divisions: [...new Set(talents.map(divisionOf))].sort().map((id) => ({ id, name: id })),
    genres: named([...talents, ...projects].flatMap((x) => x.genres ?? [])),
    audienceSegments: named(segmentIds).map((s) => ({
      ...s,
      ageBand: "18_24",
      geography: "urban",
      interestRo: s.id,
      interestEn: s.id,
    })),
    skills: named([...talents, ...projects].flatMap((x) => x.skills ?? [])),
    brandCategories: named(brands.map(categoryOf)),
    talents: talents.map((t) => ({
      id: t.id,
      name: t.id,
      type: t.type ?? "singer",
      divisionId: divisionOf(t),
      isExternal: t.isExternal ?? false,
      reach: t.reach ?? null,
      reachTrend: null,
      bio: null,
      energyLevel: t.energyLevel ?? null,
      energyType: null,
      communicationStyle: t.communicationStyle ?? null,
      fee: t.fee ?? null,
      ...STAMP,
    })),
    talentGenres: talents.flatMap((t) => (t.genres ?? []).map((genreId) => ({ talentId: t.id, genreId }))),
    talentAudiences: talents.flatMap((t) =>
      (t.segments ?? []).map((segmentId) => ({ talentId: t.id, segmentId })),
    ),
    talentSkills: talents.flatMap((t) => (t.skills ?? []).map((skillId) => ({ talentId: t.id, skillId }))),
    talentRoles: talents.flatMap((t) => (t.roles ?? []).map((role) => ({ talentId: t.id, role }))),
    talentPlatforms: talents.flatMap((t) =>
      (t.platforms ?? []).map((platform) => ({ talentId: t.id, platform })),
    ),
    unavailability: talents.flatMap((t) =>
      (t.unavailable ?? []).map(([startDate, endDate], i) => ({
        id: `una_${t.id}_${i}`,
        talentId: t.id,
        startDate,
        endDate,
        reason: null,
        ...STAMP,
      })),
    ),
    exclusivities: talents.flatMap((t) =>
      (t.exclusive ?? []).map(([brandId, startDate, endDate], i) => ({
        id: `exc_${t.id}_${i}`,
        talentId: t.id,
        brandId,
        startDate,
        endDate,
        ...STAMP,
      })),
    ),
    restrictions: (input.restrictions ?? []).map(([a, b], i) => ({
      id: `res_${i}`,
      talentAId: a < b ? a : b,
      talentBId: a < b ? b : a,
      reason: "test",
      ...STAMP,
    })),
    brands: brands.map((b) => ({ id: b.id, name: b.id, categoryId: categoryOf(b), ...STAMP })),
    brandAudiences: brands.flatMap((b) =>
      (b.segments ?? []).map((segmentId) => ({ brandId: b.id, segmentId })),
    ),
    projects: projects.map((p) => ({
      id: p.id,
      title: p.id,
      type: p.type ?? "song",
      parentId: p.parentId ?? null,
      description: null,
      status: p.status ?? "finished",
      startDate: p.startDate ?? "2024-01-01",
      endDate: null,
      brandId: p.brandId ?? null,
      budget: p.budget ?? null,
      returningGuests: p.returningGuests ?? false,
      ...STAMP,
    })),
    projectTalents: projects.flatMap((p) =>
      (p.talents ?? []).map((entry) => {
        const [talentId, role] = typeof entry === "string" ? [entry, "guest" as const] : entry;
        return { projectId: p.id, talentId, role };
      }),
    ),
    projectGenres: projects.flatMap((p) => (p.genres ?? []).map((genreId) => ({ projectId: p.id, genreId }))),
    projectAudiences: projects.flatMap((p) =>
      (p.segments ?? []).map((segmentId) => ({ projectId: p.id, segmentId })),
    ),
    projectPlatforms: projects.flatMap((p) =>
      (p.platforms ?? []).map((platform) => ({ projectId: p.id, platform })),
    ),
    projectSkills: projects.flatMap((p) => (p.skills ?? []).map((skillId) => ({ projectId: p.id, skillId }))),
    projectRoles: projects.flatMap((p) =>
      (p.openRoles ?? []).map(([role, count]) => ({ projectId: p.id, role, count })),
    ),
  };
  return activeDataSchema.parse(data);
}
