import type { ActiveData } from "../../shared/activeData";
import { problemAt } from "./seedRules";

// Graph rules 1 and 2 of docs/01-architecture/data-model.md: no orphans,
// one whole. Rules 3 and 4 say how links are read, not what the Dataset
// must hold, so there is nothing to check for them.

type Table = keyof ActiveData;

/**
 * Every link between two records, as two ids. A Role or a Platform is a
 * value, not a record, so it links nothing: two Talents who share only a
 * Platform are not linked by it here.
 */
function links(data: ActiveData): [string, string][] {
  const pairs: [string, string | null][] = [
    ...data.talents.map((r): [string, string] => [r.id, r.divisionId]),
    ...data.talentGenres.map((r): [string, string] => [r.talentId, r.genreId]),
    ...data.talentAudiences.map((r): [string, string] => [r.talentId, r.segmentId]),
    ...data.talentSkills.map((r): [string, string] => [r.talentId, r.skillId]),
    ...data.exclusivities.map((r): [string, string] => [r.talentId, r.brandId]),
    ...data.restrictions.map((r): [string, string] => [r.talentAId, r.talentBId]),
    ...data.brands.map((r): [string, string] => [r.id, r.categoryId]),
    ...data.brandAudiences.map((r): [string, string] => [r.brandId, r.segmentId]),
    ...data.projects.map((r): [string, string | null] => [r.id, r.parentId]),
    ...data.projects.map((r): [string, string | null] => [r.id, r.brandId]),
    ...data.projectTalents.map((r): [string, string] => [r.projectId, r.talentId]),
    ...data.projectGenres.map((r): [string, string] => [r.projectId, r.genreId]),
    ...data.projectAudiences.map((r): [string, string] => [r.projectId, r.segmentId]),
    ...data.projectSkills.map((r): [string, string] => [r.projectId, r.skillId]),
  ];
  return pairs.filter((pair): pair is [string, string] => pair[1] !== null);
}

/** The tables whose records are the points of the graph. */
const RECORD_TABLES = [
  "divisions",
  "genres",
  "audienceSegments",
  "skills",
  "brandCategories",
  "talents",
  "brands",
  "projects",
] as const satisfies readonly Table[];

/** Rule 1, no orphans. */
function orphans(data: ActiveData): string[] {
  const problems: string[] = [];
  const used = (ids: Iterable<string | null>) => new Set(ids);
  const flag = (table: Table, isUsed: (id: string) => boolean, message: string) =>
    (data[table] as { id: string }[]).forEach((row, i) => {
      if (!isUsed(row.id)) problems.push(problemAt(table, i, "id", `"${row.id}" ${message} (Graph rule 1)`));
    });

  const talentLinks = used([
    ...data.talentGenres.map((r) => r.talentId),
    ...data.talentAudiences.map((r) => r.talentId),
    ...data.projectTalents.map((r) => r.talentId),
  ]);
  flag("talents", (id) => talentLinks.has(id), "has no Genre, no Audience Segment and no Project");

  const brandProjects = used(data.projects.map((r) => r.brandId));
  flag("brands", (id) => brandProjects.has(id), "has no Project");

  const genres = used([...data.talentGenres, ...data.projectGenres].map((r) => r.genreId));
  flag("genres", (id) => genres.has(id), "is used by no Talent and no Project");
  const segments = used(
    [...data.talentAudiences, ...data.projectAudiences, ...data.brandAudiences].map((r) => r.segmentId),
  );
  flag("audienceSegments", (id) => segments.has(id), "is used by no Talent, no Project and no Brand");
  const skills = used([...data.talentSkills, ...data.projectSkills].map((r) => r.skillId));
  flag("skills", (id) => skills.has(id), "is used by no Talent and no Project");
  const categories = used(data.brands.map((r) => r.categoryId));
  flag("brandCategories", (id) => categories.has(id), "is used by no Brand");
  const divisions = used(data.talents.map((r) => r.divisionId));
  flag("divisions", (id) => divisions.has(id), "is used by no Talent");

  return problems;
}

/** Rule 2, one whole: the records that cannot be reached from the largest connected part. */
function unreachable(data: ActiveData): string[] {
  const neighbours = new Map<string, string[]>();
  for (const table of RECORD_TABLES) for (const row of data[table]) neighbours.set(row.id, []);
  for (const [a, b] of links(data)) {
    // A link to an id that does not exist is reported by the record rules.
    if (!neighbours.has(a) || !neighbours.has(b)) continue;
    neighbours.get(a)!.push(b);
    neighbours.get(b)!.push(a);
  }

  const partOf = new Map<string, number>();
  const sizes: number[] = [];
  for (const start of neighbours.keys()) {
    if (partOf.has(start)) continue;
    const part = sizes.length;
    const queue = [start];
    partOf.set(start, part);
    let size = 0;
    for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
      size++;
      for (const next of neighbours.get(id)!) {
        if (!partOf.has(next)) {
          partOf.set(next, part);
          queue.push(next);
        }
      }
    }
    sizes.push(size);
  }
  if (sizes.length <= 1) return [];

  // The first of the largest parts is "the rest of the data"; everything else is named.
  const main = sizes.indexOf(Math.max(...sizes));
  const problems: string[] = [];
  for (const table of RECORD_TABLES) {
    (data[table] as { id: string }[]).forEach((row, i) => {
      if (partOf.get(row.id) !== main) {
        problems.push(problemAt(table, i, "id", `"${row.id}" cannot be reached from the rest of the data (Graph rule 2)`));
      }
    });
  }
  return problems;
}

/** Every problem found; an empty list means Graph rules 1 and 2 hold. */
export const checkGraphRules = (data: ActiveData): string[] => [...orphans(data), ...unreachable(data)];
