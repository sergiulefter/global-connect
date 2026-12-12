import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ACTIVE_DATA_TABLES, activeDataSchema, type ActiveData } from "../../shared/activeData";
import { checkGraphRules } from "./graphRules";
import { checkRecordRules } from "./seedRules";

/**
 * Reads the Dataset: one `<table>.json` per table, in `dir`. Checks every
 * record against its schema and throws an error naming the file and the
 * field. Rules across records (ids that exist, Graph rules) are not checked
 * here: `loadDataset` adds them.
 */
export function readSeedFiles(dir: string): ActiveData {
  const problems: string[] = [];
  const tables: Record<string, unknown> = {};

  for (const table of ACTIVE_DATA_TABLES) {
    const file = `${table}.json`;
    let rows: unknown;
    try {
      rows = JSON.parse(readFileSync(join(dir, file), "utf8"));
    } catch (error) {
      problems.push(`${file}: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    const parsed = activeDataSchema.shape[table].safeParse(rows);
    if (parsed.success) {
      tables[table] = parsed.data;
    } else {
      for (const issue of parsed.error.issues) {
        const [row, ...field] = issue.path;
        const where = typeof row === "number" ? `row ${row + 1}, ${field.join(".") || "record"}` : "file";
        problems.push(`${file}: ${where}: ${issue.message}`);
      }
    }
  }

  if (problems.length > 0) throw new Error(`Seed files rejected:\n${problems.join("\n")}`);
  return tables as ActiveData;
}

/**
 * The Dataset, ready for the Store: every file read, every record checked,
 * and every rule of docs/01-architecture/data-model.md that needs several
 * records, Graph rules 1 and 2 included. Throws one error listing all the
 * problems, each with its file and field.
 */
export function loadDataset(dir: string): ActiveData {
  const data = readSeedFiles(dir);
  const problems = [...checkRecordRules(data), ...checkGraphRules(data)];
  if (problems.length > 0) throw new Error(`Seed files rejected:\n${problems.join("\n")}`);
  return data;
}
