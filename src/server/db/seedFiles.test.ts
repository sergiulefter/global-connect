import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ACTIVE_DATA_TABLES } from "../../shared/activeData";
import { loadDataset, readSeedFiles } from "./seedFiles";

const SEED_DIR = join(process.cwd(), "data", "seed");

describe("readSeedFiles", () => {
  it("loads the Dataset in data/seed with the sizes of dataset-template.md", () => {
    const data = readSeedFiles(SEED_DIR);
    expect(data.divisions).toHaveLength(3);
    expect(data.talents).toHaveLength(118);
    expect(data.genres).toHaveLength(12);
    expect(data.audienceSegments).toHaveLength(12);
    expect(data.skills).toHaveLength(39);
    expect(data.brandCategories).toHaveLength(0);
    expect(data.brands).toHaveLength(0);
    expect(data.projects).toHaveLength(354);
    expect(data.projects.filter((project) => project.status === "proposed")).toHaveLength(0);
    expect(data.projectTalents).toHaveLength(855);
    expect(data.projectPlatforms).toHaveLength(476);
    expect(data.projectRoles).toHaveLength(3);
    expect(data.talentSkills).toHaveLength(492);
    expect(data.talents.filter((talent) => talent.fee !== null)).toHaveLength(0);
    expect(data.projects.filter((project) => project.budget !== null)).toHaveLength(0);
    expect(data.restrictions).toHaveLength(0);
    expect(data.unavailability).toHaveLength(0);
    expect(data.exclusivities).toHaveLength(0);
  });

  it("keeps NIBIRU credits on the billed stage instead of joining the whole season", () => {
    const data = readSeedFiles(SEED_DIR);
    const cast = (projectId: string) =>
      data.projectTalents.filter((link) => link.projectId === projectId).map((link) => link.talentId).sort();
    expect(cast("prj_nibiru_beraria_2026_08_06")).toEqual(["tal_madatorricelli", "tal_ursaru"]);
    expect(cast("prj_nibiru_arena_2026_08_20")).toEqual(["tal_albert_nbn", "tal_madatorricelli", "tal_ursaru"]);
    expect(cast("prj_nibiru")).toEqual(["tal_selly"]);
    expect(cast("prj_nibiru_center_2026_09_01")).toEqual(["tal_rares"]);
    expect(cast("prj_nibiru_beraria_2026_09_01")).toEqual(["tal_albert_nbn", "tal_petre_stefan"]);
  });

  it("records Adrian Elicopter as a previous Testul Poligraf guest", () => {
    expect(readSeedFiles(SEED_DIR).projectTalents).toContainEqual({
      projectId: "prj_poligraf_adrian_elicopter_petre_stefan",
      talentId: "tal_adrian_elicopter",
      role: "guest",
    });
  });

  it("keeps Iorga's credits separate from Paul Iorga's music production", () => {
    const data = readSeedFiles(SEED_DIR);
    const credits = data.projectTalents.filter((row) => row.talentId === "tal_iorga");
    expect(data.talents.find((row) => row.id === "tal_iorga")?.name).toBe("Iorga");
    expect(Object.fromEntries(credits.map((row) => [row.projectId, row.role]))).toEqual({
      prj_buzz_house_1: "featured",
      prj_dragoste_la_tara: "lead",
      prj_fugiti_de_acasa_s3: "lead",
      prj_minte_ma_frumos_selly_iorga: "guest",
      prj_poligraf_iorga_adrian_elicopter: "guest",
    });
  });

  it("names the file and the field of a record that breaks a rule", () => {
    const dir = mkdtempSync(join(tmpdir(), "seed-"));
    for (const table of ACTIVE_DATA_TABLES) writeFileSync(join(dir, `${table}.json`), "[]");
    writeFileSync(
      join(dir, "divisions.json"),
      JSON.stringify([{ id: "div_a", name: "A" }, { id: "div_b" }]),
    );
    writeFileSync(join(dir, "genres.json"), "not json");
    expect(() => readSeedFiles(dir)).toThrowError(/divisions\.json: row 2, name/);
    expect(() => readSeedFiles(dir)).toThrowError(/genres\.json/);
  });
});

describe("loadDataset: what `npm run db:seed` refuses", () => {
  /** A copy of the real Dataset with one file changed. */
  function copyWith(file: string, change: (rows: Record<string, unknown>[]) => void): string {
    const dir = mkdtempSync(join(tmpdir(), "seed-"));
    cpSync(SEED_DIR, dir, { recursive: true });
    const rows = JSON.parse(readFileSync(join(dir, file), "utf8"));
    change(rows);
    writeFileSync(join(dir, file), JSON.stringify(rows));
    return dir;
  }

  it("accepts the real Dataset", () => {
    expect(loadDataset(SEED_DIR).talents).toHaveLength(118);
  });

  it("a record that breaks a rule of its own, naming the file and the field", () => {
    const dir = copyWith("talents.json", (rows) => (rows[4].fee = -5));
    expect(() => loadDataset(dir)).toThrowError(/^Seed files rejected:\ntalents\.json: row 5, fee: /);
  });

  it("an id that does not exist, naming the file and the field", () => {
    const dir = copyWith("projectTalents.json", (rows) => (rows[0].talentId = "tal_nobody"));
    expect(() => loadDataset(dir)).toThrowError(
      'projectTalents.json: row 1, talentId: "tal_nobody" is not an id in talents.json',
    );
  });

  it("an orphan, by Graph rule 1", () => {
    const dir = copyWith("genres.json", (rows) => rows.push({ id: "gen_unused", nameRo: "x", nameEn: "x" }));
    expect(() => loadDataset(dir)).toThrowError(
      'genres.json: row 13, id: "gen_unused" is used by no Talent and no Project (Graph rule 1)',
    );
  });

  it("a part cut off from the rest, by Graph rule 2", () => {
    // A Talent in its own Division with its own Genre: no orphan, but nothing links the three to the rest.
    const dir = copyWith("divisions.json", (rows) => rows.push({ id: "div_far", name: "Far" }));
    const add = (file: string, row: Record<string, unknown>) => {
      const rows = JSON.parse(readFileSync(join(dir, file), "utf8"));
      writeFileSync(join(dir, file), JSON.stringify([...rows, row]));
    };
    add("genres.json", { id: "gen_far", nameRo: "x", nameEn: "x" });
    const { talents } = loadDataset(SEED_DIR);
    add("talents.json", { ...talents[0], id: "tal_far", name: "Far", divisionId: "div_far" });
    add("talentGenres.json", { talentId: "tal_far", genreId: "gen_far" });
    expect(() => loadDataset(dir)).toThrowError(
      `talents.json: row ${talents.length + 1}, id: "tal_far" cannot be reached from the rest of the data (Graph rule 2)`,
    );
  });
});
