import { displayedMembers } from "@/components/displayedMembers";
import { z } from "zod";
import type { Answer } from "@/shared/api";
import type { Condition } from "@/shared/condition";
import type { Opportunity } from "@/shared/opportunity";
import { fillQueryDefaults, fixedIdea, querySchema, type Query } from "@/shared/query";

export const previewCount = 3;

const turnSchema = z.object({
  query: querySchema, question: z.string(), paused: z.boolean(),
  clarification: z.object({ prompt: z.string(), reply: z.string() }).optional(),
  version: z.number(), order: z.array(z.array(z.string())),
  pinned: z.string().nullable(), picked: z.array(z.string()).max(3),
  expanded: z.boolean().default(false),
  replies: z.array(z.object({ text: z.string(), labels: z.array(z.string()) })).default([]),
  notApplied: z.array(z.string()).default([]).optional(),
  page: z.int().nonnegative(), note: z.string().max(200).optional(),
});
// Keep complete cards in memory only. Resume revalidates the stored IDs.
export type Turn = z.infer<typeof turnSchema> & { answer?: Answer };
const storageKey = "global-connect:conversation:1";
export const limit = 20;

export function readConversation(): Turn[] {
  try {
    return z.array(turnSchema).max(limit).parse(JSON.parse(sessionStorage.getItem(storageKey) ?? "[]"));
  } catch {
    return [];
  }
}

export function saveConversation(turns: Turn[]) {
  try {
    if (turns.length) sessionStorage.setItem(storageKey, JSON.stringify(turns, (key, value) => key === "answer" ? undefined : value));
    else sessionStorage.removeItem(storageKey);
  } catch {
    // The active conversation is still usable in memory.
  }
}

export function snapshot(data: Answer) {
  return {
    version: data.dataVersion,
    order: data.facts?.map((row) => [row.talentId]) ??
      (data.projectFacts?.recording ? [[data.projectFacts.recording.projectId]] : data.projectFacts?.credits.map((row) => [row.projectId])) ??
      data.opportunities.map((o) => [o.id, ...displayedMembers(o).map((m) => m.id)]),
  };
}

export function sameResults(old: ReturnType<typeof snapshot>, data: Answer) {
  return old.version === data.dataVersion && JSON.stringify(old.order) === JSON.stringify(snapshot(data).order);
}

export function sameQuery(a: Query, b: Query) {
  return JSON.stringify(querySchema.parse(a)) === JSON.stringify(querySchema.parse(b));
}

export function canReplace(q: Query) {
  return (q.resultType === "groups" || q.resultType === "ideas") && !fixedIdea(q);
}

const identity = (value: string): Condition => ({ field: "talentId", value });
const isLock = (c: Condition, id: string) => "field" in c && c.field === "talentId" && c.value === id;
function constrain(c: Condition | undefined, extra: Condition): Condition {
  if (!c) return extra;
  return "and" in c ? { ...c, and: [...c.and, extra] } : { and: [c, extra] };
}

// Use the actual assignment, which can differ from card order. Releasing
// a previous lock leaves every other requirement on that position intact.
function release(c: Condition, id: string): Condition | undefined {
  if (isLock(c, id)) return;
  if (!("and" in c)) return c;
  const rest = c.and.filter((item) => !isLock(item, id));
  return rest.length > 1 ? { ...c, and: rest } : rest[0];
}

export function replaceMember(data: Answer, o: Opportunity, leaving: string,
  options: { excludeShown?: boolean; requirement?: Condition } = {}): Query | null {
  const q = data.query;
  const fixed = q.anchorType === "talent" ? q.anchorId : null;
  const ids = o.members.map((m) => m.id);
  if (!canReplace(q) || !ids.includes(leaving) || fixed === leaving || !data.opportunities.includes(o)) return null;
  const kept = ids.filter((id) => id !== leaving);
  const excludes = new Set([...q.excludeTalentIds, leaving]);
  if (options.excludeShown) {
    for (const card of data.opportunities) for (const { id } of card.members) if (!kept.includes(id)) excludes.add(id);
  }
  const slots: Condition[] = q.roleSlots.length
    ? q.roleSlots.map((value) => ({ field: "roles", value })) : q.positions;
  const assigned = o.positionTalentIds ?? o.assignments?.map((a) => a.talentId) ?? [];
  if (assigned.length < slots.length) return null;
  const positions: Condition[] = [];
  // Preserve the order of requested positions even if the Engine sorted
  // the card by Talent ID. Only unconstrained members can move to the end.
  const order = [...assigned, ...ids.filter((id) => !assigned.includes(id))];
  for (const [i, id] of order.entries()) {
    if (id === fixed) continue;
    const original = slots[i];
    let rule = original && release(original, id);
    const role = o.assignments?.find((a) => a.talentId === id)?.role;
    const requirements = rule && "and" in rule ? rule.and : [rule];
    if (role && q.anchorType === "project" &&
        !requirements.some((c) => c && "field" in c && c.field === "roles" && c.value === role)) {
      rule = constrain(rule, { field: "roles", value: role });
    }
    const extra = id === leaving ? options.requirement : identity(id);
    if (extra) rule = constrain(rule, extra);
    if (rule) positions.push(rule);
  }
  const result = querySchema.safeParse({ ...q, roleSlots: [], positions, excludeTalentIds: [...excludes] });
  return result.success ? result.data : null;
}

export function selectedQuery(data: Answer, ids: string[], resultType: "ideas" | "projects") {
  if (!ids.length || ids.length > 3 || new Set(ids).size !== ids.length) return null;
  const available = new Set(data.facts?.map((f) => f.talentId) ??
    data.opportunities.flatMap((o) => o.members.map((m) => m.id)));
  if (!ids.every((id) => available.has(id))) return null;
  const { query: q } = data;
  const next = fillQueryDefaults({
    anchorType: "talent", anchorId: ids[0], additionalTalentIds: ids.slice(1), resultType,
    groupSize: ids.length === 3 ? 3 : 2, profile: q.profile, connectionPreference: q.connectionPreference,
    periodStart: q.periodStart, periodEnd: q.periodEnd, budget: q.budget, projectType: q.projectType,
    collaboration: q.collaboration, pairHistory: q.pairHistory, excludeTalentIds: q.excludeTalentIds,
    differentDivisions: resultType === "ideas" && q.differentDivisions,
    ...(q.intent === "facts" && ids.length > 1 && {
      condition: q.condition, talentTypes: q.talentTypes, genreIds: q.genreIds,
      audienceSegmentIds: q.audienceSegmentIds, skillIds: q.skillIds, roles: q.roles,
      platforms: q.platforms, divisionIds: q.divisionIds, includeExternal: q.includeExternal,
      energyLevels: q.energyLevels, communicationStyles: q.communicationStyles,
    }),
  });
  const result = querySchema.safeParse(next);
  return result.success ? result.data : null;
}
