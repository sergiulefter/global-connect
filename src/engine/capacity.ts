import type { Condition } from "../shared/condition";
import type { Role } from "../shared/enums";
import type { Capacity, Opportunity } from "../shared/opportunity";
import type { Query } from "../shared/query";
import { evaluate } from "./conditions";
import type { DataIndex } from "./indexData";

type ProjectCapacity = Extract<Capacity, { kind: "project" }>;
type Placement = Pick<Opportunity, "assignments" | "positionTalentIds" | "capacityWarning">;

// Only count definite Role requirements. Alternatives within OR are resolved
// by the assignment itself, never counted as two separate openings.
function requiredRole(node: Condition): Role | undefined {
  if ("and" in node) return node.and.map(requiredRole).find(Boolean);
  if ("field" in node && node.field === "roles") return node.value as Role;
}

export function projectCapacity(query: Query, index: DataIndex) {
  const openings = index.openRoles(query.anchorId!).map(({ role, count }) => ({ role, count }));
  const places = query.resultType === "groups" ? query.groupSize : 1;
  const required = query.roles.length === 1 ? Array<Role>(places).fill(query.roles[0])
    : [...query.roleSlots, ...query.positions.map(requiredRole)];
  const missing = [...new Set(required)].flatMap((role) => {
    if (!role || !openings.length) return [];
    const count = required.filter((r) => r === role).length - (openings.find((s) => s.role === role)?.count ?? 0);
    return count > 0 ? [{ role, count }] : [];
  });
  const report: ProjectCapacity = { kind: "project", openings, missing, blocked: false };
  const slots = openings.filter(({ role }) => !query.roles.length || query.roles.includes(role));
  const enough = !missing.length && slots.reduce((sum, s) => sum + s.count, 0) >= places;

  // A flexible Talent may have to change position as well as Role. Visit
  // requested positions first, then the remaining members in Talent id order.
  function assign(ids: string[], pools: Set<string>[]): Placement | null {
    const chosen: NonNullable<Opportunity["assignments"]> = [];
    function visit(i: number): boolean {
      if (i === ids.length) return true;
      for (const id of ids) {
        if (pools[i] && !pools[i].has(id)) continue;
        if (chosen.some((a) => a.talentId === id)) continue;
        for (const { role, count } of slots) {
          if (!index.rolesOf(id).has(role) || (query.roleSlots[i] && query.roleSlots[i] !== role)) continue;
          if (chosen.filter((a) => a.role === role).length >= count) continue;
          const condition = query.positions[i];
          if (condition && evaluate(id, condition, index, undefined, false, role) !== true) continue;
          chosen.push({ talentId: id, role });
          if (visit(i + 1)) return true;
          chosen.pop();
        }
        if (!pools[i]) break;
      }
      return false;
    }

    if (enough && visit(0)) {
      return {
        ...(ids.length > 1 && { assignments: chosen }),
        ...(query.positions.length && { positionTalentIds: chosen.slice(0, pools.length).map((a) => a.talentId) }),
      };
    }
    if (query.simultaneous) {
      report.blocked = true;
      return null;
    }
    return { capacityWarning: !openings.length ? "unknown" : ids.length > 1 ? "alternatives" : "unmatched" };
  }
  return { assign, report };
}

export type OpeningCheck = ReturnType<typeof projectCapacity>["assign"];
