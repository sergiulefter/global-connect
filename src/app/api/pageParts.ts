import type { ActiveData } from "@/shared/activeData";
import { idSchema, platformSchema, roleSchema, type Platform, type Role } from "@/shared/enums";
import { ERROR_STATUS, errorBody, type ErrorCode } from "@/shared/errors";

// What the three page endpoints share: the orders of their lists and the
// error answer. Nothing here reads the Store.

const roman = new Intl.Collator("ro");
/** As JavaScript compares strings: ids, and dates as `YYYY-MM-DD`. */
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** By name as Romanian orders letters, then by id. */
export const byName = (a: { id: string; name: string }, b: { id: string; name: string }) =>
  roman.compare(a.name, b.name) || compare(a.id, b.id);
/** A Genre, a Skill or an Audience Segment: by its Romanian name, then by id. */
const byNameRo = (a: { id: string; nameRo: string }, b: { id: string; nameRo: string }) =>
  roman.compare(a.nameRo, b.nameRo) || compare(a.id, b.id);
type Dated = { id: string; startDate: string };
/** Newest first, then by id. */
export const newestFirst = (a: Dated, b: Dated) => compare(b.startDate, a.startDate) || compare(a.id, b.id);
/** Earliest start first, as a calendar reads periods, then by id. */
export const earliestFirst = (a: Dated, b: Dated) => compare(a.startDate, b.startDate) || compare(a.id, b.id);

/** Roles and Platforms in the order of data-model.md. */
export const roleOrder = (role: Role) => roleSchema.options.indexOf(role);
export const inRoleOrder = (roles: Role[]): Role[] => [...roles].sort((a, b) => roleOrder(a) - roleOrder(b));
export const inPlatformOrder = (platforms: Platform[]): Platform[] =>
  [...platforms].sort((a, b) => platformSchema.options.indexOf(a) - platformSchema.options.indexOf(b));

/** The records of a shared list that a link table points to, by Romanian name. */
export function linked<T extends { id: string; nameRo: string }>(list: T[], ids: string[]): T[] {
  const wanted = new Set(ids);
  return list.filter((item) => wanted.has(item.id)).sort(byNameRo);
}

/** What a list item about a Project shows. */
export const projectItem = (p: ActiveData["projects"][number]) => ({
  id: p.id, title: p.title, type: p.type, startDate: p.startDate, endDate: p.endDate, status: p.status,
  source: p.source, updatedAt: p.updatedAt,
});

/** How many times each id occurs. */
export function countOf(ids: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}

export const failure = (code: ErrorCode, message: string) =>
  Response.json(errorBody(code, message), { status: ERROR_STATUS[code] });

/** The id of the route, checked before the Store is read; a refusal when it is not an id. */
export async function routeId(params: Promise<{ id: string }>): Promise<string | Response> {
  const id = idSchema.safeParse((await params).id);
  return id.success ? id.data : failure("invalid_request", `id: ${id.error.issues.map((i) => i.message).join("; ")}`);
}
