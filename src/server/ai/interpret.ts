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
type ModelOutput = z.infer<typeof modelOutputSchema>;

export type Interpreted = { query: Query; unknownNames: string[] };

/** Text as people compare it: no case, no diacritics, one kind of apostrophe, single spaces. */
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[\u2018\u2019`]/g, "'")
    .replace(/\s+/g, " ")
    .trim();

/**
 * An unknown name is shown to the user, so it may only be words of the user:
 * it is written in the question, and it is not a name the lists do have.
 */
function unknownNameProblems(names: string[], question: string, data: ActiveData): string[] {
  const asked = plain(question);
  const known = new Set([...data.talents, ...data.brands].map((r) => plain(r.name)));
  for (const project of data.projects) known.add(plain(project.title));
  return names.flatMap((name) => {
    if (!asked.includes(plain(name))) return [`unknownNames: "${name}" is not written in the question; list only names copied from the question`];
    if (known.has(plain(name))) return [`unknownNames: "${name}" is a name of the lists; use its id instead`];
    return [];
  });
}

/** ai.md: the Anchor is not repeated in a filter. There it would widen the filter to everything the Anchor already has. */
function withoutRepeatedAnchor(fields: Omit<ModelOutput, "unknownNames">): typeof fields {
  const { anchorType, anchorId } = fields;
  const without = (ids: string[] | undefined) => ids?.filter((id) => id !== anchorId);
  if (anchorType === "genre") return { ...fields, genreIds: without(fields.genreIds) };
  if (anchorType === "segment") return { ...fields, audienceSegmentIds: without(fields.audienceSegmentIds) };
  return fields;
}

/**
 * The schema the model client validates with. Defaults, the rules of
 * query-spec.md, "every id exists" and "an unknown name comes from the
 * question" are part of it, so an answer that breaks one goes back to the
 * model once, with the rule that failed.
 */
export function interpretedSchema(data: ActiveData, question: string) {
  return modelOutputSchema.transform((output, ctx): Interpreted => {
    const { unknownNames = [], ...fields } = output;
    const problem = (message: string) => ctx.issues.push({ code: "custom", message, input: output });

    const complete = querySchema.safeParse(fillQueryDefaults(withoutRepeatedAnchor(fields)));
    if (!complete.success) {
      for (const issue of complete.error.issues) problem(`${issue.path.join(".")}: ${issue.message}`);
      return z.NEVER;
    }
    const problems = [
      ...findUnknownQueryIds(complete.data, data).map((id) => `rule 7: ${id} is not an id of the lists; copy ids from the lists only`),
      ...unknownNameProblems(unknownNames, question, data),
    ];
    if (problems.length > 0) {
      problems.forEach(problem);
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
    schema: interpretedSchema(data, question),
  });
  return { query, warnings: unknownNames.map((name) => ({ code: "unknown_name", params: { name } })) };
}

type Lists = { data: ActiveData; dataVersion: number };

/**
 * Interpret on the Store as it is when the answer leaves. The model takes
 * seconds; an approval in that time may remove a record the Query names, and
 * the Interface would then run a Query that is refused. If that happened,
 * the question is asked once more, with the lists as they are now.
 */
export async function interpretFromStore(
  question: string,
  read: () => Promise<Lists>,
  today: string,
  call: typeof callModel,
): Promise<InterpretAnswer> {
  const before = await read();
  const answer = await interpret(question, before.data, today, call);
  const after = await read();
  const stillValid = after.dataVersion === before.dataVersion || findUnknownQueryIds(answer.query, after.data).length === 0;
  return stillValid ? answer : interpret(question, after.data, today, call);
}
