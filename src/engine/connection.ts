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

/**
 * The Talent in the middle of a distance-2 link: of the Talents sharing a
 * Project with each of the two, the one with the smallest circle (the fewest
 * Talents it shares a Project with); ties to the smallest id. A link through
 * someone who has worked with half the catalogue says little, so the path
 * shows the most telling introduction. Null when there is none.
 */
export function closestMiddle(a: string, b: string, index: DataIndex): string | null {
  let via: string | null = null;
  let smallest = Number.POSITIVE_INFINITY;
  const others = index.collaboratorsOf(b);
  for (const id of index.collaboratorsOf(a)) {
    if (!others.has(id)) continue;
    const circle = index.collaboratorsOf(id).size;
    if (circle < smallest || (circle === smallest && via !== null && id < via)) {
      via = id;
      smallest = circle;
    }
  }
  return via;
}

/** The size of a Talent's circle: how many Talents share at least one Project with it. */
export const circleOf = (id: string, index: DataIndex): number => index.collaboratorsOf(id).size;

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

  const via = closestMiddle(fromId, toId, index);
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
 * smallest distance; at distance 2, the one whose Talent in the middle has
 * the smallest circle; ties to the smallest id. Null when the Team is empty.
 */
export function pathToTeam(
  candidateId: string,
  team: readonly string[],
  index: DataIndex,
): ConnectionPath | null {
  const rank = (path: ConnectionPath): [number, number] => [
    path.distance ?? Number.POSITIVE_INFINITY,
    path.viaTalentId === null ? 0 : circleOf(path.viaTalentId, index),
  ];
  const before = (a: [number, number], b: [number, number]) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
  let best: ConnectionPath | null = null;
  // The Team is ascending, so the first of equal ranks has the smallest id.
  for (const memberId of team) {
    const path = connectionPath(candidateId, memberId, index);
    if (best === null || before(rank(path), rank(best))) best = path;
  }
  return best;
}
