import { join } from "node:path";
import { runEngine } from "../../engine/engine";
import type { ActiveData } from "../../shared/activeData";
import type { PitchBody } from "../../shared/api";
import { fillQueryDefaults, type QueryInput } from "../../shared/query";
import { readSeedFiles } from "../db/seedFiles";

// For the Pitch tests: real cards of the real Dataset, as the Interface
// would send them after `POST /api/opportunities`.

export const TODAY = "2026-12-13";
export const data = readSeedFiles(join(process.cwd(), "data", "seed"));

/** demo-script.md, step 1: a guest for A fost o Glumă in January 2027. */
export const STEP_1: QueryInput = {
  anchorType: "project",
  anchorId: "prj_a_fost_o_gluma",
  periodStart: "2027-01-01",
  periodEnd: "2027-01-31",
  roles: ["guest"],
};

/** The body for the card at this place of the answer to a Query. */
export function cardOf(input: QueryInput, place = 0, language: PitchBody["language"] = "ro", from: ActiveData = data): PitchBody {
  const query = fillQueryDefaults({ profile: "baseline", ...input });
  return { opportunity: runEngine(query, from, TODAY).opportunities[place], query, dataVersion: 1, language };
}
