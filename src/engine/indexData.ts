import type { ActiveData } from "../shared/activeData";
import type { Platform, Role } from "../shared/enums";
import type { Brand, Exclusivity, Project, Talent, Unavailability } from "../shared/records";
import { projectHistory } from "./history";
import { sorted } from "./sets";

// Active Data comes as flat lists. The Engine reads it through this index,
// built once per run, so that no step searches a list.

type Lookup<V> = (id: string) => ReadonlySet<V>;
type Rows<R> = (id: string) => readonly R[];

export type DataIndex = {
  today: string;
  history: ReturnType<typeof projectHistory>;
  creditRole(projectId: string, talentId: string): Role | undefined;
  /** Every Talent id, ascending. */
  talentIds: readonly string[];
  campaignIds: readonly string[];
  talent(id: string): Talent;
  project(id: string): Project;
  brand(id: string): Brand;
  divisionName(divisionId: string): string;

  genresOf: Lookup<string>;
  segmentsOf: Lookup<string>;
  skillsOf: Lookup<string>;
  rolesOf: Lookup<Role>;
  platformsOf: Lookup<Platform>;
  /** The realized Projects a Talent is on. */
  projectsOf: Lookup<string>;
  /** The Brands of the `brand_campaign` Projects a Talent is on. */
  campaignBrandsOf: Lookup<string>;
  unavailabilityOf: Rows<Unavailability>;
  exclusivitiesOf: Rows<Exclusivity>;

  projectGenres: Lookup<string>;
  projectSegments: Lookup<string>;
  projectPlatforms: Lookup<Platform>;
  /** The Skills a Project needs. */
  projectSkills: Lookup<string>;
  /** The Roles of a Project's Open Roles. */
  projectRoles: Lookup<Role>;
  openRoles: Rows<ActiveData["projectRoles"][number]>;
  /** The Talents on a Project. */
  talentsOn: Lookup<string>;
  /** Team without historical series guests or compilation credits. */
  teamOn: Lookup<string>;
  /** The Projects that have this one as Parent Project. */
  childrenOf: Lookup<string>;

  brandSegments: Lookup<string>;

  /** Shared direct credits, sorted by Project id. */
  sharedProjects(a: string, b: string): readonly string[];
  /** Every Talent with a direct collaboration. */
  collaboratorsOf: Lookup<string>;
  restricted(a: string, b: string): boolean;
};

const NONE: ReadonlySet<never> = new Set<never>();
const NO_ROWS: readonly never[] = [];

function sets<R, V>(rows: readonly R[], key: (row: R) => string, value: (row: R) => V): Lookup<V> {
  const map = new Map<string, Set<V>>();
  for (const row of rows) {
    const id = key(row);
    const set = map.get(id) ?? new Set<V>();
    set.add(value(row));
    map.set(id, set);
  }
  return (id) => map.get(id) ?? NONE;
}

function rowsBy<R>(rows: readonly R[], key: (row: R) => string): Rows<R> {
  const map = new Map<string, R[]>();
  for (const row of rows) map.set(key(row), [...(map.get(key(row)) ?? []), row]);
  return (id) => map.get(id) ?? NO_ROWS;
}

function byId<R extends { id: string }>(rows: readonly R[], kind: string): (id: string) => R {
  const map = new Map(rows.map((row) => [row.id, row]));
  return (id) => {
    const row = map.get(id);
    // The Engine receives a valid Query and whole Active Data, so this is a caller's mistake.
    if (row === undefined) throw new Error(`Unknown ${kind} id: ${id}`);
    return row;
  };
}

const pairKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

export function indexData(data: ActiveData, today = "9999-12-31"): DataIndex {
  const history = projectHistory(data.projects, today);
  const realized = data.projectTalents.filter((row) => history.realized(row.projectId));
  const roles = new Map(realized.map((r) => [JSON.stringify([r.projectId, r.talentId]), r.role]));
  const talentsOn = sets(data.projectTalents, (r) => r.projectId, (r) => r.talentId);
  const teamOn = sets(data.projectTalents.filter((r) => !history.appearanceOnly(r.projectId, r.role)),
    (r) => r.projectId, (r) => r.talentId);
  const division = byId(data.divisions, "Division");

  // Strong links: two Talents on the same Project (data-model.md, Graph rule 4).
  const sharedByPair = new Map<string, string[]>();
  const collaborators = new Map<string, Set<string>>();
  for (const project of sorted(data.projects.map((p) => p.id))) {
    if (!history.direct(project)) continue;
    const onProject = sorted(teamOn(project));
    for (const a of onProject) {
      for (const b of onProject) {
        if (a >= b) continue;
        const key = pairKey(a, b);
        sharedByPair.set(key, [...(sharedByPair.get(key) ?? []), project]);
        collaborators.set(a, (collaborators.get(a) ?? new Set<string>()).add(b));
        collaborators.set(b, (collaborators.get(b) ?? new Set<string>()).add(a));
      }
    }
  }
  const campaignBrand = new Map(
    data.projects.flatMap((p) =>
      p.type === "brand_campaign" && p.brandId !== null ? [[p.id, p.brandId] as const] : [],
    ),
  );
  const restrictedPairs = new Set(data.restrictions.map((r) => pairKey(r.talentAId, r.talentBId)));

  return {
    today,
    history,
    creditRole: (projectId, talentId) => roles.get(JSON.stringify([projectId, talentId])),
    campaignIds: data.projects.filter((p) => p.type === "brand_campaign").map((p) => p.id),
    talentIds: sorted(data.talents.map((t) => t.id)),
    talent: byId(data.talents, "Talent"),
    project: byId(data.projects, "Project"),
    brand: byId(data.brands, "Brand"),
    divisionName: (id) => division(id).name,

    genresOf: sets(data.talentGenres, (r) => r.talentId, (r) => r.genreId),
    segmentsOf: sets(data.talentAudiences, (r) => r.talentId, (r) => r.segmentId),
    skillsOf: sets(data.talentSkills, (r) => r.talentId, (r) => r.skillId),
    rolesOf: sets(data.talentRoles, (r) => r.talentId, (r) => r.role),
    platformsOf: sets(data.talentPlatforms, (r) => r.talentId, (r) => r.platform),
    projectsOf: sets(realized, (r) => r.talentId, (r) => r.projectId),
    campaignBrandsOf: sets(
      realized.filter((r) => campaignBrand.has(r.projectId)),
      (r) => r.talentId,
      (r) => campaignBrand.get(r.projectId) as string,
    ),
    unavailabilityOf: rowsBy(data.unavailability, (r) => r.talentId),
    exclusivitiesOf: rowsBy(data.exclusivities, (r) => r.talentId),

    projectGenres: sets(data.projectGenres, (r) => r.projectId, (r) => r.genreId),
    projectSegments: sets(data.projectAudiences, (r) => r.projectId, (r) => r.segmentId),
    projectPlatforms: sets(data.projectPlatforms, (r) => r.projectId, (r) => r.platform),
    projectSkills: sets(data.projectSkills, (r) => r.projectId, (r) => r.skillId),
    projectRoles: sets(data.projectRoles, (r) => r.projectId, (r) => r.role),
    openRoles: rowsBy(data.projectRoles, (r) => r.projectId),
    talentsOn,
    teamOn,
    childrenOf: sets(
      data.projects.filter((p) => p.parentId !== null),
      (p) => p.parentId as string,
      (p) => p.id,
    ),

    brandSegments: sets(data.brandAudiences, (r) => r.brandId, (r) => r.segmentId),

    sharedProjects: (a, b) => sharedByPair.get(pairKey(a, b)) ?? NO_ROWS,
    collaboratorsOf: (id) => collaborators.get(id) ?? NONE,
    restricted: (a, b) => restrictedPairs.has(pairKey(a, b)),
  };
}
