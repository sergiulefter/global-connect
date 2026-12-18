import type { z } from "zod";
import type { ActiveData } from "../../shared/activeData";
import type { ProposalAction, ProposalEntity } from "../../shared/enums";
import {
  releaseSchema,
  PROPOSAL_ACTIONS,
  TALENT_FIELDS,
  projectValuesSchema,
  restrictionValuesSchema,
  talentChangesSchema,
  talentValuesSchema,
  unavailabilityValuesSchema,
  type ProposalValues,
} from "../../shared/proposal";
import { brokenRules } from "./result";

// What a Proposal asks for, checked against Active Data
// (docs/01-architecture/data-model.md, "Proposals"). Pure: the same check
// runs when a Proposal is made and again when it is approved.

type RefusalCode = "invalid_request" | "not_found" | "already_decided" | "proposal_stale";

/** A request about a Proposal that the docs say to refuse, with the error code of api.md. */
export class ProposalRefusal extends Error {
  /**
   * @param fromData True when the change is well formed and it is Active
   *   Data that does not allow it: a record that is not there, a name that
   *   is taken, a value that is already set.
   */
  constructor(
    readonly code: RefusalCode,
    message: string,
    readonly fromData = false,
  ) {
    super(message);
    this.name = "ProposalRefusal";
  }
}

/** A change as a request names it: not yet checked. */
export type ChangeInput = {
  action: ProposalAction;
  entity: ProposalEntity;
  recordId?: string | null;
  after?: ProposalValues | null;
};

/** A change that Active Data allows, with `before` filled from it. */
export type Change = {
  action: ProposalAction;
  entity: ProposalEntity;
  recordId: string | null;
  before: ProposalValues | null;
  after: ProposalValues | null;
};

function refuse(message: string, fromData = false): never {
  throw new ProposalRefusal("invalid_request", message, fromData);
}

function parsed<T>(schema: z.ZodType<T>, after: unknown): T {
  const result = schema.safeParse(after);
  if (result.success) return result.data;
  return refuse(result.error.issues.map((i) => `${["after", ...i.path].join(".")}: ${i.message}`).join("; "));
}

/** The current values of a record, in the shape of `after`; undefined when it is not in Active Data. */
export function currentValues(entity: ProposalEntity, id: string, data: ActiveData): ProposalValues | undefined {
  switch (entity) {
    case "unavailability": {
      const r = data.unavailability.find((u) => u.id === id);
      return r && { talentId: r.talentId, startDate: r.startDate, endDate: r.endDate, reason: r.reason };
    }
    case "talent": {
      const talent = data.talents.find((t) => t.id === id);
      return talent && Object.fromEntries(TALENT_FIELDS.map((field) => [field, talent[field]]));
    }
    case "project": {
      const r = data.projects.find((p) => p.id === id);
      const talents = data.projectTalents.filter((l) => l.projectId === id).map(({ talentId, role }) => ({ talentId, role }));
      return r && {
        title: r.title, type: r.type, parentId: r.parentId, description: r.description, status: r.status,
        startDate: r.startDate, endDate: r.endDate, brandId: r.brandId, budget: r.budget,
        returningGuests: r.returningGuests, talents,
      };
    }
    case "restriction": {
      const r = data.restrictions.find((x) => x.id === id);
      return r && { talentAId: r.talentAId, talentBId: r.talentBId, reason: r.reason };
    }
  }
}

/** `after`, with its defaults, once every record it names is known to exist. */
function checkedAfter(input: ChangeInput, recordId: string | null, data: ActiveData): ProposalValues {
  const missing = (field: string, id: string) => refuse(`after.${field}: ${id} is not in Active Data`, true);
  const isTalent = (id: string) => data.talents.some((t) => t.id === id);
  switch (input.entity) {
    case "unavailability": {
      const values = parsed(unavailabilityValuesSchema, input.after);
      if (!isTalent(values.talentId)) missing("talentId", values.talentId);
      return values;
    }
    case "talent": {
      const values = input.action === "edit" ? parsed(talentChangesSchema, input.after) : parsed(talentValuesSchema, input.after);
      const { divisionId, name } = values;
      if (divisionId !== undefined && !data.divisions.some((d) => d.id === divisionId)) missing("divisionId", divisionId);
      // data-model.md: the name of a Talent is unique.
      if (name !== undefined && data.talents.some((t) => t.name === name && t.id !== recordId)) {
        refuse(`after.name: another Talent is named ${name}`, true);
      }
      return values;
    }
    case "project": {
      const values = parsed(projectValuesSchema, input.after);
      const { parentId, brandId } = values;
      if (parentId !== null) {
        const parent = data.projects.find((p) => p.id === parentId);
        if (parent === undefined) missing("parentId", parentId);
      }
      if (brandId !== null && !data.brands.some((b) => b.id === brandId)) missing("brandId", brandId);
      for (const { talentId } of values.talents) if (!isTalent(talentId)) missing("talents", talentId);
      return values;
    }
    case "restriction": {
      const values = parsed(restrictionValuesSchema, input.after);
      for (const field of ["talentAId", "talentBId"] as const) if (!isTalent(values[field])) missing(field, values[field]);
      // data-model.md: stored with the smaller id first.
      const [talentAId, talentBId] = [values.talentAId, values.talentBId].sort();
      return { talentAId, talentBId, reason: values.reason };
    }
  }
}

/**
 * Checks a change against Active Data and fills `before`.
 *
 * @param keep For an `edit`: `changed` leaves out the fields that already
 *   have the new value (a new Proposal holds only what changes); `all`
 *   keeps them (an approval applies the Proposal as it was written).
 * The change is refused also when Active Data would no longer keep the
 * rules of the Dataset after it: an External Talent outside its Division,
 * an episode without the hosts of its series, a record left on its own.
 *
 * @throws ProposalRefusal `invalid_request` for a change that breaks a rule, `not_found` for a target that is not in Active Data.
 */
export function readChange(input: ChangeInput, data: ActiveData, keep: "changed" | "all" = "changed"): Change {
  const change = checkedChange(input, data, keep);
  // The record rules and the Graph rules hold after every approval, as they do after the seed.
  const broken = brokenRules(change, data);
  if (broken.length > 0) refuse(`Active Data would break a rule of the Dataset: ${broken.join("; ")}`, true);
  return change;
}

function checkedChange(input: ChangeInput, data: ActiveData, keep: "changed" | "all"): Change {
  const { action, entity } = input;
  const recordId = input.recordId ?? null;
  const after = input.after ?? null;
  if (!PROPOSAL_ACTIONS[entity].includes(action)) refuse(`action: ${action} is not allowed for ${entity}`);
  if (action === "add") {
    if (recordId !== null) refuse("recordId: must be empty for add");
    if (after === null) refuse("after: required for add");
    return { action, entity, recordId: null, before: null, after: checkedAfter(input, null, data) };
  }
  if (recordId === null) return refuse(`recordId: required for ${action}`);
  const current = currentValues(entity, recordId, data);
  if (current === undefined) throw new ProposalRefusal("not_found", `${entity} ${recordId} is not in Active Data`, true);
  if (action === "remove") {
    if (after !== null) refuse("after: must be empty for remove");
    return { action, entity, recordId, before: current, after: null };
  }
  if (after === null) refuse("after: required for edit");
  if (entity === "unavailability") {
    const dates = parsed(releaseSchema, after);
    const original = parsed(unavailabilityValuesSchema, current);
    if (dates.availableFrom < original.startDate || dates.availableTo > original.endDate ||
        (dates.availableFrom === original.startDate && dates.availableTo === original.endDate)) {
      refuse("after: expected a partial release inside the blocked period", true);
    }
    return { action, entity, recordId, before: current, after: dates };
  }
  const fields = Object.entries(checkedAfter(input, recordId, data)).filter(
    ([field, value]) => keep === "all" || value !== current[field],
  );
  if (fields.length === 0) refuse("after: every field already has this value", true);
  const before = Object.fromEntries(fields.map(([field]) => [field, current[field]]));
  return { action, entity, recordId, before, after: Object.fromEntries(fields) };
}
