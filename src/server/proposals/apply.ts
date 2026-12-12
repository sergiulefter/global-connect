import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import {
  projectValuesSchema,
  restrictionValuesSchema,
  talentChangesSchema,
  talentValuesSchema,
  unavailabilityValuesSchema,
} from "../../shared/proposal";
import type { DbOrTransaction } from "../db/client";
import * as schema from "../db/schema";
import type { Change } from "./change";

// "Applying an approved Proposal" (docs/01-architecture/data-model.md),
// step 2 and step 3. Together with seed and reset, the only code that
// writes to an Active Data table.

/** A new id with the prefix of its table. */
export const newId = (prefix: string) => `${prefix}_${randomUUID().replaceAll("-", "").slice(0, 12)}`;

/**
 * Writes one checked change to Active Data. The caller holds the
 * transaction and has checked the change against the data in it.
 *
 * @param source The Proposal's `source`: it becomes the `source` of the added or edited record.
 */
export async function applyChange(tx: DbOrTransaction, change: Change, source: string, now: Date): Promise<void> {
  const stamp = { source, updatedAt: now };
  const { action, entity } = change;
  const recordId = change.recordId ?? "";
  switch (entity) {
    case "unavailability": {
      if (action === "remove") return void (await tx.delete(schema.unavailability).where(eq(schema.unavailability.id, recordId)));
      const values = unavailabilityValuesSchema.parse(change.after);
      return void (await tx.insert(schema.unavailability).values({ id: newId("una"), ...values, ...stamp }));
    }
    case "talent": {
      // The rows that point to a Talent go with it: the tables say so (`onDelete: cascade`).
      if (action === "remove") return void (await tx.delete(schema.talents).where(eq(schema.talents.id, recordId)));
      if (action === "edit") {
        const fields = talentChangesSchema.parse(change.after);
        return void (await tx.update(schema.talents).set({ ...fields, ...stamp }).where(eq(schema.talents.id, recordId)));
      }
      const values = talentValuesSchema.parse(change.after);
      return void (await tx.insert(schema.talents).values({ id: newId("tal"), ...values, ...stamp }));
    }
    case "project": {
      if (action === "remove") {
        // data-model.md, "Deleting": its episodes are deleted too; other children only lose their parent.
        const episodes = and(eq(schema.projects.parentId, recordId), eq(schema.projects.type, "episode"));
        await tx.delete(schema.projects).where(episodes);
        return void (await tx.delete(schema.projects).where(eq(schema.projects.id, recordId)));
      }
      const { talents, ...values } = projectValuesSchema.parse(change.after);
      const projectId = newId("prj");
      await tx.insert(schema.projects).values({ id: projectId, ...values, ...stamp });
      if (talents.length > 0) await tx.insert(schema.projectTalents).values(talents.map((t) => ({ projectId, ...t })));
      return;
    }
    case "restriction": {
      if (action === "remove") return void (await tx.delete(schema.restrictions).where(eq(schema.restrictions.id, recordId)));
      const values = restrictionValuesSchema.parse(change.after);
      return void (await tx.insert(schema.restrictions).values({ id: newId("res"), ...values, ...stamp }));
    }
  }
}
