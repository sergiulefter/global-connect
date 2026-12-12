/*
  Pure comparisons over one answer (screens/ask.md, "Opportunity Card").
  Nothing is stored and nothing is scored again.
*/
import { COMPONENTS, type Component, type Opportunity, type Reason } from "@/shared/opportunity";

const order = (c: Component) => COMPONENTS.indexOf(c);

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** The applicable Reason with the most points; ties go to the table order. */
export function strongestReason(o: Opportunity): Reason | null {
  const applicable = o.reasons.filter((r) => r.applicable);
  if (applicable.length === 0) return null;
  return applicable.reduce((best, r) =>
    r.points > best.points || (r.points === best.points && order(r.component) < order(best.component)) ? r : best,
  );
}

type MemberFits = NonNullable<Opportunity["memberFitsRoles"]>;

/**
 * The Fits Roles per member, when one "Fits as {roles}" would not be true of
 * every member: a group for a Project Anchor whose members do not fit the
 * same Roles. Null otherwise: the flat list of the card says it all.
 */
export function differingFits(o: Opportunity): MemberFits | null {
  const perMember = o.memberFitsRoles;
  if (!perMember || perMember.length === 0) return null;
  const key = (item: MemberFits[number]) => item.roles.join(",");
  return perMember.every((item) => key(item) === key(perMember[0])) ? null : perMember;
}

/** The members who fit, grouped by their list of Roles, in member order. A member who can play none is left out. */
export function fitGroups(perMember: MemberFits): { roles: MemberFits[number]["roles"]; talentIds: string[] }[] {
  const groups = new Map<string, { roles: MemberFits[number]["roles"]; talentIds: string[] }>();
  for (const item of perMember) {
    if (item.roles.length === 0) continue;
    const key = item.roles.join(",");
    const group = groups.get(key) ?? { roles: item.roles, talentIds: [] };
    group.talentIds.push(item.talentId);
    groups.set(key, group);
  }
  return [...groups.values()];
}

export interface Edge {
  kind: "edge" | "strength";
  reason: Reason;
}

/**
 * "Edge": the Reason on which this Opportunity is furthest above the rest of
 * the list, as (points - median over the list) / maxPoints. Ties go to the
 * larger share of maxPoints, then to the table order. With no Reason above
 * the median: "Strength" and the strongest Reason.
 */
export function edgeOf(o: Opportunity, list: Opportunity[]): Edge | null {
  const medians = new Map<Component, number>();
  for (const c of COMPONENTS) {
    medians.set(c, median(list.map((x) => x.reasons.find((r) => r.component === c)?.points ?? 0)));
  }
  let best: { r: Reason; lead: number; share: number } | null = null;
  for (const r of o.reasons) {
    if (!r.applicable) continue;
    const lead = (r.points - medians.get(r.component)!) / r.maxPoints;
    if (lead <= 0) continue;
    const share = r.points / r.maxPoints;
    const better =
      !best ||
      lead > best.lead + 1e-9 ||
      (Math.abs(lead - best.lead) <= 1e-9 &&
        (share > best.share + 1e-9 || (Math.abs(share - best.share) <= 1e-9 && order(r.component) < order(best.r.component))));
    if (better) best = { r, lead, share };
  }
  if (best) return { kind: "edge", reason: best.r };
  const strongest = strongestReason(o);
  return strongest ? { kind: "strength", reason: strongest } : null;
}

export interface WhyFirst {
  /** Reasons where the first has more points, largest difference first (at most two). */
  ahead: Reason[];
  /** The Reason where the first has fewest points compared with the second, if any. */
  behind: Reason | null;
  /** Same points on every applicable Reason. */
  equal: boolean;
}

export function whyFirst(first: Opportunity, second: Opportunity): WhyFirst {
  const diffs = first.reasons
    .filter((r) => r.applicable)
    .map((r) => {
      const other = second.reasons.find((x) => x.component === r.component)?.points ?? 0;
      return { r, d: (r.points - other) / r.maxPoints };
    });
  const byDiff = (a: { r: Reason; d: number }, b: { r: Reason; d: number }) =>
    b.d - a.d || order(a.r.component) - order(b.r.component);
  const ahead = diffs.filter((x) => x.d > 0).sort(byDiff).slice(0, 2).map((x) => x.r);
  const behindAll = diffs.filter((x) => x.d < 0).sort((a, b) => a.d - b.d || order(a.r.component) - order(b.r.component));
  return {
    ahead,
    behind: behindAll[0]?.r ?? null,
    equal: diffs.every((x) => x.d === 0),
  };
}
