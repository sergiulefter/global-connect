import { z } from "zod";
import sources from "./compilations.json";
import type { Project } from "./records";

export const appearanceOnlySchema = z.enum(["compilation", "series_guest"]);

// Editorial classification follows the reviewed Source across imports.
// Titles and the names of people in them are never evidence.
const compilations = new Set(sources);
export function isCompilation(project: Pick<Project, "type" | "source">) {
  return project.type === "episode" && project.source.split(";").some((s) => compilations.has(s.trim()));
}
