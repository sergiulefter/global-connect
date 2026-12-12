import type { ActiveData } from "../../shared/activeData";

// The rules of docs/01-architecture/data-model.md that need more than one
// record: ids that exist, names and pairs that are unique, the shape of
// Parent Projects. Each problem names the file, the row and the field, so
// the person who wrote the Dataset can go straight to it.

type Table = keyof ActiveData;
type Row = Record<string, unknown>;

/** `talents.json: row 3, divisionId: ...`, counting rows from 1 as an editor shows them. */
export const problemAt = (table: Table, row: number, field: string, message: string): string =>
  `${table}.json: row ${row + 1}, ${field}: ${message}`;

/** The prefix of every id of a table that has ids. */
const ID_PREFIX: Partial<Record<Table, string>> = {
  divisions: "div_",
  genres: "gen_",
  audienceSegments: "seg_",
  skills: "skl_",
  brandCategories: "cat_",
  talents: "tal_",
  unavailability: "una_",
  exclusivities: "exc_",
  restrictions: "res_",
  brands: "brd_",
  projects: "prj_",
};

/** Every field that holds the id of another record: table, field, the table it points to. */
const REFERENCES: [Table, string, Table][] = [
  ["talents", "divisionId", "divisions"],
  ["talentGenres", "talentId", "talents"],
  ["talentGenres", "genreId", "genres"],
  ["talentAudiences", "talentId", "talents"],
  ["talentAudiences", "segmentId", "audienceSegments"],
  ["talentSkills", "talentId", "talents"],
  ["talentSkills", "skillId", "skills"],
  ["talentRoles", "talentId", "talents"],
  ["talentPlatforms", "talentId", "talents"],
  ["unavailability", "talentId", "talents"],
  ["exclusivities", "talentId", "talents"],
  ["exclusivities", "brandId", "brands"],
  ["restrictions", "talentAId", "talents"],
  ["restrictions", "talentBId", "talents"],
  ["brands", "categoryId", "brandCategories"],
  ["brandAudiences", "brandId", "brands"],
  ["brandAudiences", "segmentId", "audienceSegments"],
  ["projects", "parentId", "projects"],
  ["projects", "brandId", "brands"],
  ["projectTalents", "projectId", "projects"],
  ["projectTalents", "talentId", "talents"],
  ["projectGenres", "projectId", "projects"],
  ["projectGenres", "genreId", "genres"],
  ["projectAudiences", "projectId", "projects"],
  ["projectAudiences", "segmentId", "audienceSegments"],
  ["projectPlatforms", "projectId", "projects"],
  ["projectSkills", "projectId", "projects"],
  ["projectSkills", "skillId", "skills"],
  ["projectRoles", "projectId", "projects"],
];

/** The fields that may not repeat within a table: a name, or the pair of a link table. */
const UNIQUE: [Table, string[]][] = [
  ["divisions", ["name"]],
  ["talents", ["name"]],
  ["brands", ["name"]],
  ["talentGenres", ["talentId", "genreId"]],
  ["talentAudiences", ["talentId", "segmentId"]],
  ["talentSkills", ["talentId", "skillId"]],
  ["talentRoles", ["talentId", "role"]],
  ["talentPlatforms", ["talentId", "platform"]],
  ["brandAudiences", ["brandId", "segmentId"]],
  // One Role per Talent on a Project: the pair is the Project and the Talent.
  ["projectTalents", ["projectId", "talentId"]],
  ["projectGenres", ["projectId", "genreId"]],
  ["projectAudiences", ["projectId", "segmentId"]],
  ["projectPlatforms", ["projectId", "platform"]],
  ["projectSkills", ["projectId", "skillId"]],
  ["projectRoles", ["projectId", "role"]],
];

const rowsOf = (data: ActiveData, table: Table): Row[] => data[table] as Row[];

function repeated(data: ActiveData, table: Table, fields: string[], problems: string[]) {
  const seen = new Map<string, number>();
  rowsOf(data, table).forEach((row, i) => {
    const key = JSON.stringify(fields.map((field) => row[field]));
    const first = seen.get(key);
    if (first === undefined) seen.set(key, i);
    else problems.push(problemAt(table, i, fields.join(" + "), `the same as row ${first + 1}`));
  });
}

/** Every problem found, in the order of the tables; an empty list means the rules hold. */
export function checkRecordRules(data: ActiveData): string[] {
  const problems: string[] = [];

  for (const [table, prefix] of Object.entries(ID_PREFIX) as [Table, string][]) {
    rowsOf(data, table).forEach((row, i) => {
      if (!String(row.id).startsWith(prefix)) {
        problems.push(problemAt(table, i, "id", `"${row.id}" does not start with ${prefix}`));
      }
    });
    repeated(data, table, ["id"], problems);
  }
  for (const [table, fields] of UNIQUE) repeated(data, table, fields, problems);

  const ids = new Map<Table, Set<unknown>>();
  const idsOf = (table: Table) => {
    if (!ids.has(table)) ids.set(table, new Set(rowsOf(data, table).map((row) => row.id)));
    return ids.get(table)!;
  };
  for (const [table, field, target] of REFERENCES) {
    rowsOf(data, table).forEach((row, i) => {
      const value = row[field];
      if (value !== null && !idsOf(target).has(value)) {
        problems.push(problemAt(table, i, field, `"${value}" is not an id in ${target}.json`));
      }
    });
  }

  const projectById = new Map(data.projects.map((project) => [project.id, project]));
  const withTalents = new Set(data.projectTalents.map((row) => row.projectId));
  data.projects.forEach((project, i) => {
    const parent = project.parentId === null ? undefined : projectById.get(project.parentId);
    if (parent !== undefined && parent.parentId !== null) {
      problems.push(problemAt("projects", i, "parentId", `"${parent.id}" has a Parent Project itself`));
    }
    if (project.status !== "proposed" && !withTalents.has(project.id)) {
      problems.push(problemAt("projects", i, "status", `a Project that is ${project.status} needs at least one Talent`));
    }
  });

  return problems;
}
