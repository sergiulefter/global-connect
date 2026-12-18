import { retainedPeriods } from "../../shared/calendar";
import { projectTree } from "../../engine/history";
import type { ActiveData } from "../../shared/activeData";
import {
  projectValuesSchema,
  restrictionValuesSchema,
  talentChangesSchema,
  talentValuesSchema,
  unavailabilityValuesSchema,
} from "../../shared/proposal";
import { checkGraphRules } from "../db/graphRules";
import { checkRecordRules } from "../db/seedRules";
import type { Change } from "./change";

// Active Data as it would be after a change, and the rules of the Dataset
// that it would then break (docs/01-architecture/data-model.md: the record
// rules, Graph rules 1 and 2, "Deleting"). Pure: nothing is written. The
// same question is asked when a Proposal is made and when it is approved.

/** The id a new record has here. Only its prefix matters: the result is checked, never stored. */
const NEW_ID = { unavailability: "una_new", talent: "tal_new", project: "prj_new", restriction: "res_new" } as const;
const STAMP = { source: "Proposal", updatedAt: "2000-01-01T00:00:00.000Z" };

/** Active Data after the change, with the rows that go with a deleted Talent or Project gone too. */
export function resultOf(change: Change, data: ActiveData): ActiveData {
  const { action, entity, recordId } = change;
  const without = <T>(rows: T[], gone: (row: T) => boolean) => rows.filter((row) => !gone(row));
  switch (entity) {
    case "unavailability": {
      if (action === "remove") return { ...data, unavailability: without(data.unavailability, (u) => u.id === recordId) };
      if (action === "edit") return { ...data, unavailability: data.unavailability.flatMap((u) =>
        u.id === recordId ? retainedPeriods(change).map((part, i) => ({ ...u, ...part, id: i ? NEW_ID.unavailability : u.id })) : [u]) };
      const values = unavailabilityValuesSchema.parse(change.after);
      return { ...data, unavailability: [...data.unavailability, { id: NEW_ID.unavailability, ...values, ...STAMP }] };
    }
    case "talent": {
      if (action === "add") {
        return { ...data, talents: [...data.talents, { id: NEW_ID.talent, ...talentValuesSchema.parse(change.after), ...STAMP }] };
      }
      if (action === "edit") {
        const fields = talentChangesSchema.parse(change.after);
        return { ...data, talents: data.talents.map((t) => (t.id === recordId ? { ...t, ...fields } : t)) };
      }
      const his = (row: { talentId: string }) => row.talentId === recordId;
      return {
        ...data,
        talents: without(data.talents, (t) => t.id === recordId),
        talentGenres: without(data.talentGenres, his),
        talentAudiences: without(data.talentAudiences, his),
        talentSkills: without(data.talentSkills, his),
        talentRoles: without(data.talentRoles, his),
        talentPlatforms: without(data.talentPlatforms, his),
        unavailability: without(data.unavailability, his),
        exclusivities: without(data.exclusivities, his),
        projectTalents: without(data.projectTalents, his),
        restrictions: without(data.restrictions, (r) => r.talentAId === recordId || r.talentBId === recordId),
      };
    }
    case "project": {
      if (action === "add") {
        const { talents, ...values } = projectValuesSchema.parse(change.after);
        const links = talents.map((t) => ({ projectId: NEW_ID.project, ...t }));
        return {
          ...data,
          projects: [...data.projects, { id: NEW_ID.project, ...values, ...STAMP }],
          projectTalents: [...data.projectTalents, ...links],
        };
      }
      // Its episodes go with it; its other children only lose their parent.
      const gone = new Set([recordId]);
      for (const id of gone) {
        for (const p of data.projects) if (p.parentId === id && p.type === "episode") gone.add(p.id);
      }
      const its = (row: { projectId: string }) => gone.has(row.projectId);
      return {
        ...data,
        projects: without(data.projects, (p) => gone.has(p.id)).map((p) => (gone.has(p.parentId ?? "") ? { ...p, parentId: null } : p)),
        projectTalents: without(data.projectTalents, its),
        projectGenres: without(data.projectGenres, its),
        projectAudiences: without(data.projectAudiences, its),
        projectPlatforms: without(data.projectPlatforms, its),
        projectSkills: without(data.projectSkills, its),
        projectRoles: without(data.projectRoles, its),
      };
    }
    case "restriction": {
      if (action === "remove") return { ...data, restrictions: without(data.restrictions, (r) => r.id === recordId) };
      const values = restrictionValuesSchema.parse(change.after);
      return { ...data, restrictions: [...data.restrictions, { id: NEW_ID.restriction, ...values, ...STAMP }] };
    }
  }
}

/**
 * The rules of the Dataset that Active Data breaks. The seed names a row by
 * its number in the file; here a row is named by its id, which stays the
 * same when another row goes.
 */
export const datasetProblems = (data: ActiveData): string[] =>
  [...checkRecordRules(data), ...checkGraphRules(data)].map((problem) =>
    problem.replace(/^(\w+)\.json: row (\d+), /, (_whole, table: keyof ActiveData, row: string) => {
      const record: Record<string, unknown> = data[table][Number(row) - 1];
      return `${table} ${typeof record.id === "string" ? record.id : JSON.stringify(record)}, `;
    }),
  );

/**
 * data-model.md: a Talent added by a Proposal may have no Genre, Audience
 * Segment or Project yet (a Proposal cannot give it one); its Division links
 * it to the rest.
 */
const NEW_TALENT_ALONE = `"${NEW_ID.talent}" has no Genre, no Audience Segment and no Project`;

/** The rules that hold in `before` and no longer hold in `after`. */
export function newProblems(before: ActiveData, after: ActiveData): string[] {
  const known = new Set(datasetProblems(before));
  const problems = datasetProblems(after).filter((problem) => !known.has(problem));
  // Check both the preview and the transaction result. A detached programme
  // would otherwise become evidence that its entire cast worked together.
  if (!problems.length && after.projects.length < before.projects.length) {
    const original = projectTree(before.projects);
    const remaining = projectTree(after.projects);
    const changed = after.projects.find(({ id }) => original.lineup(id) && !remaining.lineup(id));
    if (changed) problems.push(`Removing the Parent Project would classify the lineup of ${changed.id} as direct collaboration`);
  }
  return problems;
}

/** The rules of the Dataset that this change would break; empty when Active Data stays whole. */
export const brokenRules = (change: Change, data: ActiveData): string[] =>
  newProblems(data, resultOf(change, data)).filter((problem) => !problem.includes(NEW_TALENT_ALONE));
