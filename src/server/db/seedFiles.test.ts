import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ACTIVE_DATA_TABLES } from "../../shared/activeData";
import { readSeedFiles } from "./seedFiles";

const SEED_DIR = join(process.cwd(), "data", "seed");

describe("readSeedFiles", () => {
  it("loads the Dataset in data/seed with the sizes of dataset-template.md", () => {
    const data = readSeedFiles(SEED_DIR);
    expect(data.divisions).toHaveLength(3);
    expect(data.talents).toHaveLength(40);
    expect(data.genres).toHaveLength(12);
    expect(data.audienceSegments).toHaveLength(12);
    expect(data.skills).toHaveLength(15);
    expect(data.brandCategories).toHaveLength(5);
    expect(data.brands).toHaveLength(10);
    expect(data.projects).toHaveLength(83);
    expect(data.restrictions).toHaveLength(0);
    expect(data.unavailability).toHaveLength(5);
    expect(data.exclusivities).toHaveLength(4);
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
