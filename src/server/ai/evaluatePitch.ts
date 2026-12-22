// Fixed lineups isolate Pitch from Interpret and ranking. Read the resulting
// pairs side by side for filmability, interaction, language and repetition.
// Run live only after the managed Mac checks in docs/05-ops/models.md.
import { closeSync, existsSync, openSync, writeSync } from "node:fs";
import { resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { readQuery } from "../../app/api/opportunities/answer";
import { answerSchema, pitchAnswerSchema, type PitchAnswer } from "../../shared/api";
import { openDb } from "../db/client";
import { readStore } from "../db/readStore";
import { today } from "../today";
import { localRegression } from "./regressionLocal";

const trio = "iraffael theo_zeciu albert_nbn";
const edits = ["Altă idee", "Mai amuzant", "Pe TikTok, 30 de secunde"];
type Brief = { cast: string; language?: "en" | "ro"; auto?: boolean; nonMusic?: true; revisions?: string[] };
const cases: Brief[] = [
  { cast: trio, auto: true }, { cast: trio }, { cast: trio, auto: true, language: "en" },
  { cast: "iraffael theo_zeciu" }, { cast: "iraffael albert_nbn" }, { cast: "theo_zeciu albert_nbn" },
  { cast: "theo_zeciu gami ian" }, { cast: "selly albert_nbn" }, { cast: "imogen iraffael puya" },
  { cast: "dracea micutzu" }, { cast: "selly theo_zeciu dracea" }, { cast: "theo_zeciu smiley" },
  { cast: "micutzu delia" }, { cast: "zbir costi_max albert_nbn" }, { cast: "selly iraffael" },
  { cast: "gami theo_zeciu", language: "en" }, { cast: "dracea george_tanase", language: "en" },
  { cast: "micutzu catalin_bordea teo_teohari" }, { cast: "theo_zeciu antonia", language: "en" },
  { cast: "bie_adam andra_gogan" }, { cast: "xslayder iraffael theo_zeciu" }, { cast: "mihai_bobonete pavel_bartos" },
  { cast: "delia the_motans" }, { cast: "selly killa_fonic", language: "en" }, { cast: "theo_zeciu rares" },
  { cast: "smiley inna" }, { cast: "albert_nbn petre_stefan" }, { cast: "theo_zeciu xslayder", language: "en" },
  { cast: trio, auto: true, revisions: edits }, { cast: trio, nonMusic: true },
];

async function run() {
  const { values } = parseArgs({ options: { live: { type: "boolean" }, report: { type: "string" } } });
  if (!values.report || resolve(values.report).startsWith(process.cwd() + sep)) throw Error("Use a new private report path outside the repo");
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const { db, close } = openDb();
  let file: number | undefined;
  try {
    const fd = openSync(values.report, "wx", 0o600);
    file = fd;
    const write = (value: unknown) => writeSync(fd, JSON.stringify(value) + "\n");
    const store = await readStore(db);
    const date = today();
    const request = localRegression(store, date, !!values.live);
    const dataVersion = store.dataVersion;
    write({ date, dataVersion, live: !!values.live });
    let failures = 0;
    for (const [i, brief] of cases.entries()) {
      const { cast, auto, language = "ro", nonMusic, revisions = [] } = brief;
      const [anchorId, ...additionalTalentIds] = cast.split(" ").map(s => "tal_" + s);
      const input = readQuery({ query: {
        anchorType: "talent", anchorId, additionalTalentIds, resultType: "ideas",
        projectType: auto ? null : "video_series", nonMusic,
      } });
      if (!input.ok) throw Error(input.message);
      const { query, opportunities } = answerSchema.parse(await request("/api/opportunities", { query: input.value }));
      const [opportunity] = opportunities;
      if (opportunities.length !== 1 || opportunity.ideaType !== "video_series" ||
        opportunity.id !== [anchorId, ...additionalTalentIds].sort().join("+")) throw Error("Unexpected cast or format at " + i);
      if (!values.live) { write({ i, cast, language, query }); continue; }
      let last: PitchAnswer | undefined;
      for (const edit of [undefined, ...revisions]) {
        const revise = last && { idea: last.pitch, constraints: last.constraints, request: edit };
        const start = performance.now();
        try {
          last = pitchAnswerSchema.parse(await request("/api/ai/pitch", { query, opportunity, language, dataVersion, revise }));
          if (last.cached) throw Error("Cached answer");
          write({ i, cast, language, edit, ms: Math.round(performance.now() - start), pitch: last.pitch });
        } catch (error) {
          if (!(error instanceof Error && error.message === "ai_invalid_output")) throw error;
          write({ i, cast, language, edit, error: error.message });
          failures++;
          break;
        }
      }
    }
    if (date !== today() || (await readStore(db)).dataVersion !== dataVersion) throw Error("Date or data changed");
    console.log({ cases: cases.length, live: !!values.live, failures });
    if (failures) process.exitCode = 1;
  } finally { if (file !== undefined) closeSync(file); await close(); }
}

run().catch((e: unknown) => {
  console.error("Incomplete Pitch evaluation", e instanceof Error ? e.message : "Unexpected error");
  process.exitCode = 1;
});
