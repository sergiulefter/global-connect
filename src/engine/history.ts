import type { Project } from "../shared/records";

/** Lineup classification depends on the full tree, independently of dates. */
export function projectTree(projects: readonly Project[]) {
  const byId = new Map(projects.map((p) => [p.id, p]));
  const ancestors = new Map<string, Set<string>>();
  const descendants = new Map<string, Set<string>>();
  const lineup = new Set<string>();
  for (const p of projects) {
    const chain = new Set<string>();
    ancestors.set(p.id, chain);
    if (p.type === "festival") lineup.add(p.id);
    for (let id = p.parentId; id; ) {
      if (chain.has(id) || id === p.id) throw new Error("Project cycle");
      const parent = byId.get(id);
      if (!parent) throw new Error("Missing Parent Project");
      chain.add(id);
      if (!descendants.has(id)) descendants.set(id, new Set());
      descendants.get(id)!.add(p.id);
      if (p.type === "live_show" && (parent.type === "festival" || parent.type === "live_show")) lineup.add(p.id);
      id = parent.parentId;
    }
  }
  const empty = new Set<string>();
  return {
    lineup: (id: string) => lineup.has(id),
    ancestors: (id: string): ReadonlySet<string> => ancestors.get(id) ?? empty,
    descendants: (id: string): ReadonlySet<string> => descendants.get(id) ?? empty,
  };
}

export function projectHistory(projects: readonly Project[], today: string) {
  const tree = projectTree(projects);
  const realized = new Set(projects.filter((p) => p.status !== "proposed" && p.startDate <= today).map((p) => p.id));
  return {
    ...tree,
    realized: (id: string) => realized.has(id),
    direct: (id: string) => realized.has(id) && !tree.lineup(id),
  };
}
