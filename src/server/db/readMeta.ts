import { sql } from "drizzle-orm";
import { z } from "zod";
import { metaSchema } from "../../shared/api";
import { projectTalentSchema } from "../../shared/records";
import { createReader, tableList } from "./snapshot";

// Fetch only the columns the API exposes. The Globe needs the two ids from
// each Project link, without the Role or any other data used for scoring.
const lists = metaSchema.omit({ dataVersion: true, pendingProposalCount: true }).extend({
  projects: z.array(metaSchema.shape.projects.element.omit({ talentIds: true })),
  projectTalents: z.array(projectTalentSchema.pick({ projectId: true, talentId: true })),
});

const tables = Object.keys(lists.shape) as (keyof typeof lists.shape)[];
const projection = sql.join(
  tables.map((name) => tableList(name, Object.keys(lists.shape[name].element.shape))),
  sql`, `,
);

export const readMeta = createReader(projection, lists);
export type MetaContent = Awaited<ReturnType<typeof readMeta>>;
