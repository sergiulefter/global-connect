import { z } from "zod";
import type { ActiveData } from "../../shared/activeData";
import type { InterpretAnswer } from "../../shared/api";
import { fillQueryDefaults, findUnknownQueryIds, queryInputSchema, querySchema, type Query } from "../../shared/query";
import type { InterpretCache } from "./interpretCache";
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

/** Whether `words` stand in `text` as whole words: "Toni" is not in "Antonia". Both are `plain`. */
function hasWords(text: string, words: string): boolean {
  const escaped = words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "u").test(text);
}

/** The names of the Talents, the Project and the Brand a Query names. */
function namesUsedBy(query: Query, data: ActiveData): string[] {
  const talentIds = new Set(query.excludeTalentIds);
  if (query.anchorType === "talent" && query.anchorId !== null) talentIds.add(query.anchorId);
  return [
    ...data.talents.filter((t) => talentIds.has(t.id)).map((t) => t.name),
    ...data.projects.filter((p) => query.anchorType === "project" && p.id === query.anchorId).map((p) => p.title),
    ...data.brands.filter((b) => query.anchorType === "brand" && b.id === query.anchorId).map((b) => b.name),
  ];
}

/**
 * An unknown name is shown to the user, so it may only be words of the user
 * about something the lists do not have: it is written in the question, it
 * is not a name of the lists, and it is not a piece of a name the Query
 * itself uses ("A fost o Glumă" next to the Anchor "A fost o Glumă cu ...").
 */
function unknownNameProblems(names: string[], question: string, query: Query, data: ActiveData): string[] {
  const asked = plain(question);
  const known = new Set([...data.talents, ...data.brands].map((r) => plain(r.name)));
  for (const project of data.projects) known.add(plain(project.title));
  const used = namesUsedBy(query, data);
  return names.flatMap((name) => {
    const words = plain(name);
    if (!hasWords(asked, words)) return [`unknownNames: "${name}" is not written in the question; list only names copied from the question`];
    if (known.has(words)) return [`unknownNames: "${name}" is a name of the lists; use its id instead`];
    // Only a piece of a used name. A longer name is another person: "Antonia Bennett" is not Antonia.
    const sameAs = used.find((usedName) => hasWords(plain(usedName), words));
    if (sameAs !== undefined) return [`unknownNames: "${name}" is "${sameAs}", which your answer already uses; it is not unknown`];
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
      ...unknownNameProblems(unknownNames, question, complete.data, data),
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
  system = interpretSystemMessage(data, today),
): Promise<InterpretAnswer> {
  const { query, unknownNames } = await call({
    job: "interpret",
    system,
    user: question,
    schema: interpretedSchema(data, question),
  });
  return { query, warnings: unknownNames.map((name) => ({ code: "unknown_name", params: { name } })) };
}

type Lists = { data: ActiveData; dataVersion: number };

/** More approvals than this while one question is read is not a demo, and not worth a fourth model call. */
const MAX_ASKS = 3;

/**
 * Interpret on the Store as it is when the answer leaves. The model takes
 * seconds; an approval in that time may remove a record the Query names, and
 * the Interface would then run a Query that is refused. When that happened,
 * the question is asked again, with the lists as they are now.
 */
export async function interpretFromStore(
  question: string,
  read: () => Promise<Lists>,
  today: string,
  call: typeof callModel,
  cache: InterpretCache,
): Promise<InterpretAnswer> {
  let lists = await read();
  for (let asks = 1; asks <= MAX_ASKS; asks++) {
    const { data, dataVersion } = lists;
    const system = interpretSystemMessage(data, today);
    const answer = await cache.get({ question, today, dataVersion, system }, () =>
      interpret(question, data, today, call, system),
    );
    const now = await read();
    if (now.dataVersion === lists.dataVersion || findUnknownQueryIds(answer.query, now.data).length === 0) return answer;
    lists = now;
  }
  throw new Error(`Active Data changed under the question ${MAX_ASKS} times in a row`);
}
