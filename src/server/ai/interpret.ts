import { z } from "zod";
import type { ActiveData } from "../../shared/activeData";
import type { InterpretAnswer } from "../../shared/api";
import { fillQueryDefaults, findUnknownQueryIds, queryInputSchema, querySchema, type Query } from "../../shared/query";
import { interpretSystemMessage } from "./interpretPrompt";
import type { callModel } from "./modelClient";

// Job 1, Interpret (docs/01-architecture/ai.md): a question in, one Query
// out. The model only fills in fields; whether they make a Query is decided
// here, and the Engine alone chooses Talents.

/** What the model may write: any subset of the Query fields, and the names it could not match. */
const modelOutputSchema = queryInputSchema.extend({ unknownNames: z.array(z.string().trim().min(1)).optional() });

export type Interpreted = { query: Query; unknownNames: string[] };

/**
 * The schema the model client validates with. Defaults, the rules of
 * query-spec.md and "every id exists" are part of it, so an answer that
 * breaks one goes back to the model once, with the rule that failed.
 */
export function interpretedSchema(data: ActiveData) {
  return modelOutputSchema.transform((output, ctx): Interpreted => {
    const { unknownNames = [], ...fields } = output;
    const problem = (message: string) => ctx.issues.push({ code: "custom", message, input: output });

    const complete = querySchema.safeParse(fillQueryDefaults(fields));
    if (!complete.success) {
      for (const issue of complete.error.issues) problem(`${issue.path.join(".")}: ${issue.message}`);
      return z.NEVER;
    }
    const unknownIds = findUnknownQueryIds(complete.data, data);
    if (unknownIds.length > 0) {
      for (const id of unknownIds) problem(`rule 7: ${id} is not an id of the lists; copy ids from the lists only`);
      return z.NEVER;
    }
    return { query: complete.data, unknownNames: [...new Set(unknownNames)] };
  });
}

/**
 * @param call The model client; a test passes its own.
 * @param today `YYYY-MM-DD`, read once by the endpoint.
 */
export async function interpret(
  question: string,
  data: ActiveData,
  today: string,
  call: typeof callModel,
): Promise<InterpretAnswer> {
  const { query, unknownNames } = await call({
    job: "interpret",
    system: interpretSystemMessage(data, today),
    user: question,
    schema: interpretedSchema(data),
  });
  return { query, warnings: unknownNames.map((name) => ({ code: "unknown_name", params: { name } })) };
}
