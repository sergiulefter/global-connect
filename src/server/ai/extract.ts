import { z } from "zod";
import type { ActiveData } from "../../shared/activeData";
import type { Language } from "../../shared/api";
import { dateSchema, idSchema, talentTypeSchema } from "../../shared/enums";
import { projectValuesSchema, talentFieldSchema } from "../../shared/proposal";
import { ProposalRefusal, readChange, type ChangeInput } from "../proposals/change";
import type { Draft } from "../proposals/store";
import { summaryOf } from "../proposals/summary";
import { extractSystemMessage, extractUserMessage } from "./extractPrompt";
import type { callModel } from "./modelClient";

// Job 2, Extract (docs/01-architecture/ai.md): the text of the Edit Box in,
// Proposals out. The model only names changes; whether each one can be a
// Proposal is decided here, by the rules every Proposal goes through, and
// nothing changes until a person approves.

/** The `source` of every Proposal that Extract makes. */
export const AI_SOURCE = "AI, from text entered by the marketing team";

const text = z.string().trim().min(1);
const note = z.string().nullable().optional();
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

/**
 * The schema the model client validates with. A change that is not well
 * formed (a value of the wrong kind, an end before the start) goes back to
 * the model once. A well formed change that Active Data does not allow is
 * dropped, as ai.md says: an id that is in no list, nothing to remove, a
 * value that is already set.
 */
export function extractedSchema(data: ActiveData, today: string, language: Language) {
  return modelOutputSchema.transform((output, ctx): Draft[] => {
    const drafts: Draft[] = [];
    output.changes.forEach((modelChange, index) => {
      for (const input of inputsOf(modelChange, data, today)) {
        try {
          const checked = readChange(input, data);
          const summary = summaryOf(checked, data, language);
          drafts.push({ ...checked, summary, source: AI_SOURCE, reason: modelChange.reason, origin: "ai" });
        } catch (error) {
          if (!(error instanceof ProposalRefusal)) throw error;
          if (error.fromData) continue;
          ctx.issues.push({ code: "custom", message: `changes.${index} (${modelChange.kind}): ${error.message}`, input: modelChange });
        }
      }
    });
    return drafts;
  });
}

/**
 * @param today `YYYY-MM-DD`, read once by the endpoint.
 * @param call The model client; a test passes its own.
 * @returns The Proposals the text asks for, checked and worded, not yet stored.
 */
export function extract(text: string, language: Language, data: ActiveData, today: string, call: typeof callModel): Promise<Draft[]> {
  return call({
    job: "extract",
    system: extractSystemMessage(data, today),
    user: extractUserMessage(text, language),
    schema: extractedSchema(data, today, language),
  });
}
