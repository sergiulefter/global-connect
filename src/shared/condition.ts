import { z } from "zod";
import { communicationStyleSchema, dateSchema, genderSchema, energyLevelSchema, idSchema, platformSchema, projectTypeSchema, roleSchema, talentTypeSchema } from "./enums";

export const profileSchema = z.enum(["auto", "baseline", "music", "entertainment", "marketing"]);
export type Profile = z.infer<typeof profileSchema>;

export const historySchema = z.strictObject({
  projectId: idSchema.optional(),
  scope: z.enum(["self", "descendants", "tree"]).optional(),
  types: z.array(projectTypeSchema).min(1).optional(),
  roles: z.array(roleSchema).min(1).optional(),
  brandId: idSchema.optional(),
  withTalentId: idSchema.optional(),
  withRoles: z.array(roleSchema).min(1).optional(),
  countBy: z.literal("collaborators").optional(),
  link: z.enum(["direct", "lineup"]).optional(),
  status: z.enum(["active", "finished"]).optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  min: z.int().nonnegative().optional(),
  max: z.int().nonnegative().optional(),
}).superRefine((h, ctx) => {
  const fail = (message: string) => ctx.addIssue({ code: "custom", message });
  if (h.countBy && (h.link !== "direct" || h.withTalentId)) fail("Counting collaborators requires direct work without a fixed partner");
  if (h.scope && !h.projectId) fail("scope requires projectId");
  if (h.withRoles && !h.withTalentId) fail("withRoles requires withTalentId");
  if (h.from && h.to && h.from > h.to) fail("from must not be after to");
  if (h.min !== undefined && h.max !== undefined && h.min > h.max) fail("min exceeds max");
});
export type HistoryFilter = z.infer<typeof historySchema>;

export const fields = {
  talentTypes: talentTypeSchema, divisionIds: idSchema, genreIds: idSchema,
  audienceSegmentIds: idSchema, skillIds: idSchema, roles: roleSchema, platforms: platformSchema,
  energyLevels: energyLevelSchema, communicationStyles: communicationStyleSchema,
  gender: genderSchema, talentId: idSchema, external: z.enum(["yes", "no"]),
};
export type Field = keyof typeof fields;
export const fieldNames = Object.keys(fields) as Field[];
const criterion = z.strictObject({ field: z.enum(fieldNames), value: idSchema }).refine(
  ({ field, value }) => fields[field].safeParse(value).success, "Invalid criterion value",
);
export type Condition = z.infer<typeof criterion> | { history: HistoryFilter }
  | { and: Condition[]; sameProject?: true } | { or: Condition[] } | { not: Condition };

const node: z.ZodType<Condition> = z.lazy(() => z.union([
  criterion, z.strictObject({ history: historySchema }),
  z.strictObject({ and: z.array(node).min(1), sameProject: z.literal(true).optional() }), z.strictObject({ or: z.array(node).min(1) }),
  z.strictObject({ not: node }),
]));

// Bound traversal before recursive parsing, including malformed input.
export const conditionSchema = z.unknown().refine((value) => {
  let remaining = 64;
  function bounded(v: unknown, depth: number): boolean {
    if (--remaining < 0 || depth > 6) return false;
    if (!v || typeof v !== "object") return true;
    const c = v as Record<string, unknown>;
    return (!("not" in c) || bounded(c.not, depth + 1)) &&
      [c.and, c.or].every((list) => !Array.isArray(list) || list.every((child) => bounded(child, depth + 1)));
  }
  return bounded(value, 1);
}, "Condition exceeds 6 levels or 64 nodes").pipe(node);

export function leaves(c: Condition): Extract<Condition, { field: Field } | { history: HistoryFilter }>[] {
  if ("and" in c) return c.and.flatMap(leaves);
  if ("or" in c) return c.or.flatMap(leaves);
  return "not" in c ? leaves(c.not) : [c];
}

export const realitySkill = "skl_reality_race";
type Experience = Extract<Condition, { history: HistoryFilter } | { field: Field }>;

// An OR of positive credits can prove one experience in several ways.
// Never make an optional branch or an absence into a required credit.
export function experienceTests(c: Condition): Experience[][] {
  if ("and" in c) return c.and.flatMap(child =>
    "and" in child && child.sameProject ? [] : experienceTests(child));
  if ("or" in c) {
    if (c.or.some(child => "and" in child)) return [];
    const choices = c.or.map(experienceTests);
    return choices.every(parts => parts.length === 1) ? [choices.flat(2)] : [];
  }
  if ("history" in c) {
    const { min, max } = c.history;
    return (min ?? (max === undefined ? 1 : 0)) > 0 ? [[c]] : [];
  }
  return "field" in c && c.field === "skillIds" && c.value === realitySkill ? [[c]] : [];
}

export const groupOperators = ["at_least", "at_most", "exactly"] as const;
export const maxGroupConditions = 8;

export const groupConditionSchema = z.strictObject({
  operator: z.enum(groupOperators),
  count: z.int().min(0).max(3),
  condition: conditionSchema,
});
export type GroupCondition = z.infer<typeof groupConditionSchema>;

/** All member-level criteria referenced by a search, including counted ones. */
export function queryConditions(query: { condition: Condition | null; groupConditions: GroupCondition[]; positions: Condition[] }) {
  const counted = query.groupConditions.map((rule) => rule.condition);
  return [...(query.condition ? [query.condition] : []), ...counted, ...query.positions];
}
