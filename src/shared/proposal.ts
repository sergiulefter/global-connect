import { z } from "zod";
import * as e from "./enums";

// A Proposal (docs/01-architecture/data-model.md, "Proposals"): a suggested
// add, edit or removal that a person approves or rejects. Not Active Data.
// The schemas of `after` are here too, one per entity, because the form of
// the Interface and the server check the same fields.

/** Text the Store can hold: PostgreSQL has no place for the character U+0000. */
export const storedTextSchema = z.string().refine((value) => !value.includes("\u0000"), { message: "the character U+0000 cannot be stored" });
const text = storedTextSchema.trim().min(1);
/** The largest whole number the Store holds: an `integer` column of PostgreSQL. */
export const MAX_INTEGER = 2_147_483_647;
const money = z.number().int().min(0).max(MAX_INTEGER).nullable();
/** A day the Store can hold: PostgreSQL has no year 0. */
const day = e.dateSchema.refine((date) => date >= "0001-01-01", { message: "no date before the year 1" });
const endNotBeforeStart = {
  check: (r: { startDate: string; endDate: string | null }) => r.endDate === null || r.endDate >= r.startDate,
  issue: { message: "endDate is before startDate", path: ["endDate"] },
};

/** `after` of an unavailability. */
export const unavailabilityValuesSchema = z
  .strictObject({
    talentId: e.idSchema,
    startDate: day,
    endDate: day,
    reason: storedTextSchema.nullable().default(null),
  })
  .refine(endNotBeforeStart.check, endNotBeforeStart.issue);

export const releaseSchema = z.strictObject({ availableFrom: day, availableTo: day })
  .refine((r) => r.availableFrom <= r.availableTo, { message: "Invalid release dates" });

const talentFields = {
  name: text,
  type: e.talentTypeSchema,
  divisionId: e.idSchema,
  isExternal: z.boolean(),
  reach: money,
  reachTrend: e.trendSchema.nullable(),
  bio: storedTextSchema.max(300).nullable(),
  energyLevel: e.energyLevelSchema.nullable(),
  energyType: e.energyTypeSchema.nullable(),
  communicationStyle: e.communicationStyleSchema.nullable(),
  fee: money,
};
export const TALENT_FIELDS = Object.keys(talentFields) as (keyof typeof talentFields)[];
export const talentFieldSchema = z.enum(TALENT_FIELDS);
export type TalentField = z.infer<typeof talentFieldSchema>;

/** `after` of a new Talent: what is not given is not known. */
export const talentValuesSchema = z.strictObject({
  ...talentFields,
  isExternal: talentFields.isExternal.default(false),
  reach: talentFields.reach.default(null),
  reachTrend: talentFields.reachTrend.default(null),
  bio: talentFields.bio.default(null),
  energyLevel: talentFields.energyLevel.default(null),
  energyType: talentFields.energyType.default(null),
  communicationStyle: talentFields.communicationStyle.default(null),
  fee: talentFields.fee.default(null),
});

/** `after` of an edited Talent: only the fields that change, at least one. */
export const talentChangesSchema = z
  .strictObject(talentFields)
  .partial()
  .refine((fields) => Object.keys(fields).length > 0, { message: "no field to change" });

/** `after` of a new Project. */
export const projectValuesSchema = z
  .strictObject({
    title: text,
    type: e.projectTypeSchema,
    parentId: e.idSchema.nullable().default(null),
    description: storedTextSchema.max(400).nullable().default(null),
    status: e.projectStatusSchema,
    startDate: day,
    endDate: day.nullable().default(null),
    brandId: e.idSchema.nullable().default(null),
    budget: money.default(null),
    returningGuests: z.boolean().default(false),
    talents: z.array(z.strictObject({ talentId: e.idSchema, role: e.roleSchema })).default([]),
  })
  .refine(endNotBeforeStart.check, endNotBeforeStart.issue)
  .refine((p) => p.type !== "episode" || p.parentId !== null, {
    message: "an episode needs a Parent Project",
    path: ["parentId"],
  })
  .refine((p) => p.type !== "brand_campaign" || p.brandId !== null, {
    message: "a brand_campaign needs a Brand",
    path: ["brandId"],
  })
  .refine((p) => new Set(p.talents.map((t) => t.talentId)).size === p.talents.length, {
    message: "a Talent is on a Project once",
    path: ["talents"],
  });

/** `after` of a Restriction. The server stores the pair with the smaller id first. */
export const restrictionValuesSchema = z
  .strictObject({ talentAId: e.idSchema, talentBId: e.idSchema, reason: text })
  .refine((r) => r.talentAId !== r.talentBId, { message: "the two Talents must differ", path: ["talentBId"] });

/** The actions each entity allows (data-model.md, "Allowed combinations"). */
export const PROPOSAL_ACTIONS: Record<e.ProposalEntity, readonly e.ProposalAction[]> = {
  unavailability: ["add", "edit", "remove"],
  talent: ["add", "edit", "remove"],
  project: ["add", "remove"],
  restriction: ["add", "remove"],
};

/** The fields of `before` and `after` of each entity, in the order of data-model.md. */
export const PROPOSAL_FIELDS: Record<e.ProposalEntity, readonly string[]> = {
  unavailability: ["talentId", "startDate", "endDate", "reason", "availableFrom", "availableTo"],
  talent: TALENT_FIELDS,
  project: ["title", "type", "parentId", "description", "status", "startDate", "endDate", "brandId", "budget", "returningGuests", "talents"],
  restriction: ["talentAId", "talentBId", "reason"],
};

/** The fields of `before` or `after`, by name. Their shape depends on the entity. */
export const proposalValuesSchema = z.record(z.string(), z.unknown());
export type ProposalValues = z.infer<typeof proposalValuesSchema>;

/** The fixed text of `decidedBy`: there are no accounts. */
export const DECIDED_BY = "Marketing team";

export const proposalSchema = z.strictObject({
  id: e.idSchema,
  action: e.proposalActionSchema,
  entity: e.proposalEntitySchema,
  /** The record an `edit` or a `remove` targets; null for `add`. */
  recordId: e.idSchema.nullable(),
  /** The current values; null for `add`. */
  before: proposalValuesSchema.nullable(),
  /** The new values; null for `remove`. */
  after: proposalValuesSchema.nullable(),
  /** One sentence a person can read, in the language of the request that made the Proposal. */
  summary: z.string().min(1),
  source: z.string().min(1),
  reason: z.string().min(1),
  origin: e.proposalOriginSchema,
  status: e.proposalStatusSchema,
  createdAt: e.timestampSchema,
  decidedBy: z.string().nullable(),
  decidedAt: e.timestampSchema.nullable(),
});
export type Proposal = z.infer<typeof proposalSchema>;
