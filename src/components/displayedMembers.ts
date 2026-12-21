import type { Opportunity } from "@/shared/opportunity";

// The Engine sorts members by ID. On screen, assigned Roles come first,
// in the order of the brief. Ordinal references must follow the same order.
export function displayedMembers<T extends { id: string }>(
  card: Pick<Opportunity, "assignments"> & { members: T[] },
): T[] {
  const placed = card.assignments?.map((a) => a.talentId) ?? [];
  if (!placed.length) return card.members;
  return [
    ...placed.flatMap((id) => card.members.filter((member) => member.id === id)),
    ...card.members.filter((member) => !placed.includes(member.id)),
  ];
}
