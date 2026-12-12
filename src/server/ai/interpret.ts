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

/**
 * What the model may write: any subset of the Query fields, the names it
 * could not match, the one of them the question starts from, and, with a
 * current search, whether the question refines it.
 */
const modelOutputSchema = queryInputSchema.extend({
  unknownNames: z.array(z.string().trim().min(1)).optional(),
  unknownStart: z.string().trim().min(1).optional(),
  mode: z.enum(["new", "refine"]).optional(),
});
type ModelOutput = z.infer<typeof modelOutputSchema>;
type QueryFields = Omit<ModelOutput, "unknownNames" | "unknownStart" | "mode">;

export type Interpreted = { query: Query; unknownNames: string[]; unknownStart: string | null };

/** A request Interpret refuses before any model call: a current search that names a removed record. */
export class InterpretRefusal extends Error {
  readonly code = "invalid_request" as const;
}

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
function withoutRepeatedAnchor(fields: QueryFields): QueryFields {
  const { anchorType, anchorId } = fields;
  const without = (ids: string[] | undefined) => ids?.filter((id) => id !== anchorId);
  if (anchorType === "genre") return { ...fields, genreIds: without(fields.genreIds) };
  if (anchorType === "segment") return { ...fields, audienceSegmentIds: without(fields.audienceSegmentIds) };
  return fields;
}

/**
 * ai.md, refining: the changes the model wrote, on top of the current
 * search. A field written replaces the current one, a list the whole list.
 * A new Anchor brings back the defaults of Result Type and goal unless the
 * model wrote them (query-spec.md rule 9).
 */
function refined(current: Query, changes: QueryFields): QueryFields {
  const base: QueryFields = { ...current };
  const anchorType = changes.anchorType === undefined ? current.anchorType : changes.anchorType;
  const anchorId = changes.anchorId === undefined ? current.anchorId : changes.anchorId;
  if (anchorType !== current.anchorType || anchorId !== current.anchorId) {
    delete base.resultType;
    delete base.goal;
  }
  return { ...base, ...Object.fromEntries(Object.entries(changes).filter(([, v]) => v !== undefined)) };
}

/** The fields of a Query that differ from their defaults for its Anchor: the current search as the model reads it. */
export function currentSearchFields(query: Query): Partial<Query> {
  // The defaults of Result Type and goal depend on the Anchor; the Anchor itself is always written when there is one.
  const defaults = { ...fillQueryDefaults({ anchorType: query.anchorType }), anchorType: null };
  return Object.fromEntries(
    Object.entries(query).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(defaults[key as keyof Query])),
  ) as Partial<Query>;
}

/** The user message: the question alone, or after the current search it follows. */
export function interpretUserMessage(question: string, current?: Query): string {
  return current === undefined ? question : `Current search: ${JSON.stringify(currentSearchFields(current))}\nQuestion: ${question}`;
}

/** ai.md, a name the data does not have: it stands in only through a Segment or a Genre Anchor. */
function unknownStartProblems(start: string | undefined, names: string[], query: Query): string[] {
  if (start === undefined) return [];
  if (!names.some((name) => plain(name) === plain(start))) return [`unknownStart: "${start}" is not in unknownNames; write it there too`];
  if (query.anchorType !== null && query.anchorType !== "segment" && query.anchorType !== "genre") {
    return [`unknownStart: for "${start}" the Anchor is the Audience Segment of its public or a Genre, or there is no Anchor`];
  }
  return [];
}

/**
 * The schema the model client validates with. Defaults, the rules of
 * query-spec.md, "every id exists" and "an unknown name comes from the
 * question" are part of it, so an answer that breaks one goes back to the
 * model once, with the rule that failed.
 */
export function interpretedSchema(data: ActiveData, question: string, current?: Query) {
  return modelOutputSchema.transform((output, ctx): Interpreted => {
    const { unknownNames = [], unknownStart, mode, ...fields } = output;
    const problem = (message: string) => ctx.issues.push({ code: "custom", message, input: output });
    if (current !== undefined && mode === undefined) {
      problem("mode: the message gives a current search; write mode new or refine");
      return z.NEVER;
    }

    const asked = current !== undefined && mode === "refine" ? refined(current, fields) : fields;
    const complete = querySchema.safeParse(fillQueryDefaults(withoutRepeatedAnchor(asked)));
    if (!complete.success) {
      for (const issue of complete.error.issues) problem(`${issue.path.join(".")}: ${issue.message}`);
      return z.NEVER;
    }
    const problems = [
      ...findUnknownQueryIds(complete.data, data).map((id) => `rule 7: ${id} is not an id of the lists; copy ids from the lists only`),
      ...unknownNameProblems(unknownNames, question, complete.data, data),
      ...unknownStartProblems(unknownStart, unknownNames, complete.data),
    ];
    if (problems.length > 0) {
      problems.forEach(problem);
      return z.NEVER;
    }
    return { query: complete.data, unknownNames: [...new Set(unknownNames)], unknownStart: unknownStart ?? null };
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
  current?: Query,
): Promise<InterpretAnswer> {
  const { query, unknownNames, unknownStart } = await call({
    job: "interpret",
    system,
    user: interpretUserMessage(question, current),
    schema: interpretedSchema(data, question, current),
  });
  const others = unknownNames.filter((name) => unknownStart === null || plain(name) !== plain(unknownStart));
  const warnings: InterpretAnswer["warnings"] = others.map((name) => ({ code: "unknown_name", params: { name } }));
  if (unknownStart !== null) warnings.unshift({ code: query.anchorType === null ? "unknown_start" : "stand_in", params: { name: unknownStart } });
  return { query, warnings };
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
  current?: Query,
): Promise<InterpretAnswer> {
  let lists = await read();
  for (let asks = 1; asks <= MAX_ASKS; asks++) {
    const { data, dataVersion } = lists;
    const removed = current === undefined ? [] : findUnknownQueryIds(current, data);
    if (removed.length > 0) throw new InterpretRefusal(`current: rule 7: not in Active Data: ${removed.join(", ")}`);
    const system = interpretSystemMessage(data, today);
    const user = interpretUserMessage(question, current);
    const answer = await cache.get({ question: user, today, dataVersion, system }, () =>
      interpret(question, data, today, call, system, current),
    );
    const now = await read();
    if (now.dataVersion === lists.dataVersion || findUnknownQueryIds(answer.query, now.data).length === 0) return answer;
    lists = now;
  }
  throw new Error(`Active Data changed under the question ${MAX_ASKS} times in a row`);
}
