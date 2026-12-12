import { COMPONENTS, type Component, type Reason, type ReasonOf } from "../shared/opportunity";
import type { Query } from "../shared/query";
import { hasExperience } from "./experience";
import { HALF, meanPoints, toPoints, type Fraction } from "./fraction";
import type { DataIndex } from "./indexData";
import type { PairScore } from "./pairs";
import { sharedByAll, unionSize } from "./sets";
import type { Target } from "./target";
import { MAX_POINTS } from "./values";

// Step 4 of docs/01-architecture/engine.md for Result Type `groups`: the
// value of a component is the mean over the compared pairs.

/** skills and roles are never part of a `groups` question. */
const NEVER = toPoints(MAX_POINTS.skills, HALF);

/** A pair the component does not apply to counts 0.5 in the mean. */
export function points(
  component: Component,
  a: Fraction | null,
  b?: Fraction | null,
  c?: Fraction | null,
): number {
  return meanPoints(MAX_POINTS[component], a ?? HALF, b === null ? HALF : b, c === null ? HALF : c);
}

/** The points of the eight components, in table order, from the group's pairs alone. */
export function groupPoints(pairs: readonly PairScore[]): number[] {
  const [a, b, c] = pairs;
  return [
    points("audience", a.audience, b?.audience, c?.audience),
    points("connection", a.connection, b?.connection, c?.connection),
    NEVER,
    NEVER,
    points("genre", a.genre, b?.genre, c?.genre),
    points("experience", a.experience, b?.experience, c?.experience),
    points("platform", a.platform, b?.platform, c?.platform),
    points("home", a.home, b?.home, c?.home),
  ];
}

/** The eight Reasons of a group. Their points are `groupPoints`; this adds what the sentences need. */
export function groupReasons(
  memberIds: readonly string[],
  pairs: readonly PairScore[],
  target: Target,
  query: Query,
  index: DataIndex,
): Reason[] {
  const pointsOf = groupPoints(pairs);
  // The Reason is applicable when its component applies to at least one pair.
  const applies = (value: (pair: PairScore) => Fraction | null) => pairs.some((p) => value(p) !== null);
  const reason = <C extends Component>(
    component: C,
    applicable: boolean,
    params: ReasonOf<C>["params"],
  ): ReasonOf<C> =>
    ({
      component,
      points: pointsOf[COMPONENTS.indexOf(component)],
      maxPoints: MAX_POINTS[component],
      applicable,
      params,
    }) as ReasonOf<C>;

  const segments = memberIds.map(index.segmentsOf);
  const count = (distance: 1 | 2 | null) => pairs.filter((p) => p.distance === distance).length;
  const { projectType } = target;
  const experienced =
    projectType === null ? 0 : memberIds.filter((id) => hasExperience(id, projectType, null, index)).length;
  const internal = memberIds.filter((id) => !index.talent(id).isExternal).length;

  return [
    reason("audience", applies((p) => p.audience), {
      goal: query.goal,
      // Over the whole group: the segments all members have, and all the segments they have.
      sharedCount: sharedByAll(segments).length,
      totalCount: unionSize(segments),
    }),
    reason("connection", true, {
      directPairs: count(1),
      viaPairs: count(2),
      unconnectedPairs: count(null),
    }),
    reason("skills", false, { matchedSkillIds: [], missingSkillIds: [] }),
    reason("roles", false, { matchedRoles: [] }),
    reason("genre", applies((p) => p.genre), {
      sharedCount: sharedByAll(memberIds.map(index.genresOf)).length,
    }),
    reason("experience", projectType !== null, {
      projectType,
      withExperience: experienced,
      total: memberIds.length,
    }),
    reason("platform", applies((p) => p.platform), {
      sharedPlatforms: sharedByAll(memberIds.map(index.platformsOf)),
    }),
    reason("home", true, { internalCount: internal, total: memberIds.length }),
  ];
}
