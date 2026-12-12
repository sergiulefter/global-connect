import type { ConnectionPath } from "../shared/opportunity";
import type { DataIndex } from "./indexData";

// Connection Paths (docs/01-architecture/engine.md, step 5). Only shared
// Projects are links: distance 1 is a shared Project, distance 2 is a third
// Talent who shares a Project with each. Nothing longer is looked for.

/** The most recent of some Projects, by the date of a Project; ties to the smallest id. */
function mostRecent(projectIds: readonly string[], index: DataIndex): string {
  return projectIds.reduce((best, id) => {
    const a = index.project(best).startDate;
    const b = index.project(id).startDate;
    return b > a || (b === a && id < best) ? id : best;
  });
}

/** The distance alone, without choosing the Talent in the middle or the Projects. */
export function connectionDistance(a: string, b: string, index: DataIndex): 1 | 2 | null {
  if (index.sharedProjects(a, b).length > 0) return 1;
  const others = index.collaboratorsOf(b);
  for (const id of index.collaboratorsOf(a)) if (others.has(id)) return 2;
  return null;
}

export function connectionPath(fromId: string, toId: string, index: DataIndex): ConnectionPath {
  const direct = index.sharedProjects(fromId, toId);
  if (direct.length > 0) {
    return {
      fromId,
      toId,
      distance: 1,
      viaTalentId: null,
      projectIds: [mostRecent(direct, index)],
    };
  }

  // The Talent in the middle: the one sharing the most Projects with the pair
  // in total; ties to the smallest id.
  let via: string | null = null;
  let most = 0;
  const others = index.collaboratorsOf(toId);
  for (const id of index.collaboratorsOf(fromId)) {
    if (!others.has(id)) continue;
    const total = index.sharedProjects(fromId, id).length + index.sharedProjects(id, toId).length;
    if (total > most || (total === most && via !== null && id < via)) {
      via = id;
      most = total;
    }
  }
  if (via === null) return { fromId, toId, distance: null, viaTalentId: null, projectIds: [] };

  return {
    fromId,
    toId,
    distance: 2,
    viaTalentId: via,
    projectIds: [
      mostRecent(index.sharedProjects(fromId, via), index),
      mostRecent(index.sharedProjects(via, toId), index),
    ],
  };
}

/**
 * With `people`: the one path from the Candidate to the Team member at the
 * smallest distance; ties to the smallest id. Null when the Team is empty.
 */
export function pathToTeam(
  candidateId: string,
  team: readonly string[],
  index: DataIndex,
): ConnectionPath | null {
  const rank = (path: ConnectionPath): number => path.distance ?? Number.POSITIVE_INFINITY;
  let best: ConnectionPath | null = null;
  // The Team is ascending, so the first of equal distances has the smallest id.
  for (const memberId of team) {
    const path = connectionPath(candidateId, memberId, index);
    if (best === null || rank(path) < rank(best)) best = path;
  }
  return best;
}
