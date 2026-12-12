import { z } from "zod";
import type { ActiveData } from "../../shared/activeData";
import type { Language } from "../../shared/api";
import { dateSchema, idSchema, talentTypeSchema } from "../../shared/enums";
import { projectValuesSchema, storedTextSchema, talentFieldSchema } from "../../shared/proposal";
import { ProposalRefusal, readChange, type ChangeInput } from "../proposals/change";
import type { Draft } from "../proposals/store";
import { summaryOf } from "../proposals/summary";
import { extractSystemMessage, extractUserMessage } from "./extractPrompt";
import type { callModel } from "./modelClient";
import { sentenceCount } from "./sentences";

// Job 2, Extract (docs/01-architecture/ai.md): the text of the Edit Box in,
// Proposals out. The model only names changes; whether each one can be a
// Proposal is decided here, by the rules every Proposal goes through, and
// nothing changes until a person approves.

/** The `source` of every Proposal that Extract makes. */
export const AI_SOURCE = "AI, from text entered by the marketing team";

const text = storedTextSchema.trim().min(1);
const note = storedTextSchema.nullable().optional();
const change = <K extends string, S extends z.ZodRawShape>(kind: K, fields: S) =>
  z.strictObject({ kind: z.literal(kind), reason: text, ...fields });

/** One change as the model writes it: the kinds and fields of ai.md. */
const modelChangeSchema = z.discriminatedUnion("kind", [
  change("add_unavailability", { talentId: idSchema, startDate: dateSchema, endDate: dateSchema, note }),
  change("remove_unavailability", { talentId: idSchema }),
  change("edit_talent", { talentId: idSchema, field: talentFieldSchema, value: z.unknown() }),
  change("add_talent", { name: text, type: talentTypeSchema, divisionId: idSchema, isExternal: z.boolean().optional() }),
  change("remove_talent", { talentId: idSchema }),
  change("add_project", projectValuesSchema.shape),
  change("add_restriction", { talentAId: idSchema, talentBId: idSchema, note }),
  change("remove_restriction", { talentAId: idSchema, talentBId: idSchema }),
]);
type ModelChange = z.infer<typeof modelChangeSchema>;
const modelOutputSchema = z.strictObject({ changes: z.array(modelChangeSchema) });

/** The Proposals one change of the model asks for: none, one, or one per record to remove. */
function inputsOf(change: ModelChange, data: ActiveData, today: string): ChangeInput[] {
  switch (change.kind) {
    case "add_unavailability": {
      const { talentId, startDate, endDate } = change;
      return [{ action: "add", entity: "unavailability", after: { talentId, startDate, endDate, reason: change.note ?? null } }];
    }
    case "remove_unavailability":
      // ai.md: one Proposal per unavailability record of that Talent that ends on or after today.
      return data.unavailability
        .filter((u) => u.talentId === change.talentId && u.endDate >= today)
        .map((u) => ({ action: "remove", entity: "unavailability", recordId: u.id }));
    case "edit_talent":
      return [{ action: "edit", entity: "talent", recordId: change.talentId, after: { [change.field]: change.value } }];
    case "add_talent": {
      const { name, type, divisionId, isExternal } = change;
      return [{ action: "add", entity: "talent", after: { name, type, divisionId, isExternal: isExternal ?? false } }];
    }
    case "remove_talent":
      return [{ action: "remove", entity: "talent", recordId: change.talentId }];
    case "add_project": {
      const fields = Object.entries(change).filter(([field]) => field !== "kind" && field !== "reason");
      return [{ action: "add", entity: "project", after: Object.fromEntries(fields) }];
    }
    case "add_restriction": {
      // A Restriction needs a reason; when the text gives no cause, the sentence about it is the reason.
      const reason = change.note?.trim() || change.reason;
      return [{ action: "add", entity: "restriction", after: { talentAId: change.talentAId, talentBId: change.talentBId, reason } }];
    }
    case "remove_restriction": {
      const pair = [change.talentAId, change.talentBId].sort().join(" ");
      return data.restrictions
        .filter((r) => `${r.talentAId} ${r.talentBId}` === pair)
        .map((r) => ({ action: "remove", entity: "restriction", recordId: r.id }));
    }
  }
}

/** A change to check against Active Data, with the reason to keep on its Proposal and where it came from. */
type Asked = { input: ChangeInput; reasons: string[]; from: string };

/**
 * What the changes of one answer ask for, in their order. The
 * `edit_talent` changes for one Talent are one request (ai.md): fields
 * that depend on each other, External and its Division, are then checked
 * together, and stand or fall together.
 */
function askedOf(changes: ModelChange[], data: ActiveData, today: string): Asked[] {
  const asked: Asked[] = [];
  const edits = new Map<string, Asked>();
  changes.forEach((change, index) => {
    const from = `changes.${index} (${change.kind})`;
    const edit = change.kind === "edit_talent" ? edits.get(change.talentId) : undefined;
    if (change.kind === "edit_talent" && edit !== undefined) {
      edit.input.after = { ...edit.input.after, [change.field]: change.value };
      if (!edit.reasons.includes(change.reason)) edit.reasons.push(change.reason);
      return;
    }
    for (const input of inputsOf(change, data, today)) {
      const one: Asked = { input, reasons: [change.reason], from };
      if (change.kind === "edit_talent") edits.set(change.talentId, one);
      asked.push(one);
    }
  });
  return asked;
}

/**
 * The Proposals that the model's changes make on this Active Data. A change
 * that Active Data does not allow is dropped, as ai.md says: an id that is
 * in no list, nothing to remove, a value that is already set, a rule of the
 * Dataset that would break. A change that is not well formed is a problem
 * for the model to correct.
 */
function draftsOf(changes: ModelChange[], data: ActiveData, today: string, language: Language) {
  const drafts: Draft[] = [];
  const problems: string[] = [];
  for (const { input, reasons, from } of askedOf(changes, data, today)) {
    try {
      const checked = readChange(input, data);
      const summary = summaryOf(checked, data, language);
      drafts.push({ ...checked, summary, source: AI_SOURCE, reason: reasons.join(" "), origin: "ai" });
    } catch (error) {
      if (!(error instanceof ProposalRefusal)) throw error;
      if (!error.fromData) problems.push(`${from}: ${error.message}`);
    }
  }
  return { drafts, problems };
}

/**
 * The schema the model client validates with: the changes of ai.md, each
 * well formed (a value of the right kind, an end not before the start) and
 * with a reason of one sentence. What fails goes back to the model once.
 * It returns the model's changes, not Proposals: those are made from the
 * changes on Active Data as it is when they are stored.
 */
export function extractedSchema(data: ActiveData, today: string, language: Language) {
  const names = [...data.talents.map((t) => t.name), ...data.projects.map((p) => p.title), ...data.brands.map((b) => b.name)];
  return modelOutputSchema.transform((output, ctx): ModelChange[] => {
    const problems = output.changes.flatMap((change, index) => {
      // ai.md: the reason is one sentence. It is shown on the card and kept in History.
      const sentences = sentenceCount(change.reason, names, language);
      return sentences === 1 ? [] : [`changes.${index}.reason: ${sentences} sentences; write one sentence`];
    });
    problems.push(...draftsOf(output.changes, data, today, language).problems);
    for (const message of problems) ctx.issues.push({ code: "custom", message, input: output });
    return output.changes;
  });
}

type Lists = { data: ActiveData; dataVersion: number };

/**
 * Extract on the Store as it is when the answer leaves. The model takes
 * seconds, and Active Data may change in that time: a Talent is removed, an
 * unavailability is approved, the database is reset to the same Data
 * Version. So the Store is read again after the model answered, and the
 * Proposals are made from the model's changes on what is there then.
 *
 * @param read Reads the Store; called before the model is asked and again after it answered.
 * @param today `YYYY-MM-DD`, read once by the endpoint.
 * @param call The model client; a test passes its own.
 * @returns The Proposals the text asks for, checked and worded, not yet stored.
 */
export async function extractFromStore(
  text: string,
  language: Language,
  read: () => Promise<Lists>,
  today: string,
  call: typeof callModel,
): Promise<Draft[]> {
  const asked = await read();
  const changes = await call({
    job: "extract",
    system: extractSystemMessage(asked.data, today),
    user: extractUserMessage(text, language),
    schema: extractedSchema(asked.data, today, language),
  });
  return draftsOf(changes, (await read()).data, today, language).drafts;
}

/** Extract on Active Data that does not change meanwhile. */
export const extract = (text: string, language: Language, data: ActiveData, today: string, call: typeof callModel): Promise<Draft[]> =>
  extractFromStore(text, language, () => Promise.resolve({ data, dataVersion: 0 }), today, call);
