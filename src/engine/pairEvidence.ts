import type { ProjectFacts } from "../shared/opportunity";
import type { ProjectFactRequest } from "../shared/query";

type PairEvidence =
  | { kind: "reciprocal" | "unclear" | "both" | "lineupsOnly" | "directOnly" }
  | { kind: "feature"; lead: string; featured: string };

/** Read only the filtered, dated evidence in this answer. A mutual
 * collaborator and a shared lineup cannot establish direct work. */
export function pairEvidence(request: ProjectFactRequest, facts: ProjectFacts): PairEvidence | null {
  const { talentId: a, withTalentId: b, kind } = request;
  if (!b) return null;
  if (kind === "relationship" || (kind === "projects" && !request.projectId)) {
    if (facts.lineups.length) return { kind: facts.credits.length ? "both" : "lineupsOnly" };
    return facts.credits.length ? { kind: "directOnly" } : null;
  }
  if (kind !== "songs") return null;

  // Billing order, a co-lead and two featured credits say nothing about
  // who featured on whose recording. Require both roles on the same row.
  const leads = new Set<string>();
  for (const row of facts.credits) {
    if (row.lineup || row.appearanceOnly || (row.type !== "song" && row.type !== "music_video")) continue;
    const first = row.participants.find(p => p.talentId === a)?.role;
    const second = row.participants.find(p => p.talentId === b)?.role;
    if (first === "lead" && second === "featured") leads.add(a);
    if (second === "lead" && first === "featured") leads.add(b);
  }
  if (!leads.size) return { kind: "unclear" };
  if (leads.size === 2) return { kind: "reciprocal" };
  return { kind: "feature", lead: leads.has(a) ? a : b, featured: leads.has(a) ? b : a };
}
