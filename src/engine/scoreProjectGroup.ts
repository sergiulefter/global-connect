import { weights, type Weights } from "./profiles";
import { COMPONENTS, type Component, type Reason, type ReasonOf } from "../shared/opportunity";
import type { Query } from "../shared/query";
import type { DataIndex } from "./indexData";
import type { PairScore } from "./pairs";
import { points } from "./scoreGroup";
import type { PersonParts } from "./scorePerson";
import { overlap, shared, without } from "./sets";
import type { Target } from "./target";
import { MAX_POINTS } from "./values";

// Step 4 of docs/01-architecture/engine.md for a group with a Project
// Anchor: each member against the Project as with `people`, the members
// against each other as with `groups`.

/**
 * The points of the eight components, in table order. `connection` is the
 * mean over the pairs of members; every other component is the mean of the
 * members' `people` values, where a member it does not apply to counts 0.5.
 */
export function projectGroupPoints(members: readonly PersonParts[], pairs: readonly PairScore[], max: Weights = MAX_POINTS): number[] {
  const [a, b, c] = members;
  return [
    points(max, "audience", a.audience.value, b.audience.value, c?.audience.value),
    points(max, "connection", pairs[0].connection, pairs[1]?.connection, pairs[2]?.connection),
    points(max, "skills", a.skills.value, b.skills.value, c?.skills.value),
    points(max, "roles", a.roles.value, b.roles.value, c?.roles.value),
    points(max, "genre", a.genre.value, b.genre.value, c?.genre.value),
    points(max, "experience", a.experience.value, b.experience.value, c?.experience.value),
    points(max, "platform", a.platform.value, b.platform.value, c?.platform.value),
    points(max, "home", a.home.value, b.home.value, c?.home.value),
  ];
}

/** The eight Reasons of the group. Their points are `projectGroupPoints`; this adds what the sentences need. */
export function projectGroupReasons(
  memberIds: readonly string[],
  /** The `people` parts of the members, in member order. */
  members: readonly PersonParts[],
  pairs: readonly PairScore[],
  target: Target,
  query: Query,
  index: DataIndex,
): Reason[] {
  const max = weights(query.profile, target.projectType);
  const pointsOf = projectGroupPoints(members, pairs, max);
  const reason = <C extends Component>(component: C, applicable: boolean, params: ReasonOf<C>["params"]): ReasonOf<C> =>
    ({
      component,
      points: pointsOf[COMPONENTS.indexOf(component)],
      maxPoints: max[component],
      applicable,
      params,
    }) as ReasonOf<C>;
  // The Reason is applicable when its component applies to at least one member.
  const applies = (component: Exclude<Component, "connection">) =>
    members.some((parts) => parts[component].value !== null);

  // One list or count for the whole card: what the Target has in common with at least one member.
  const ofAnyMember = <T>(of: (id: string) => ReadonlySet<T>): ReadonlySet<T> =>
    new Set(memberIds.flatMap((id) => [...of(id)]));
  const segments = target.segments === null ? { shared: 0, total: 0 } : overlap(target.segments, ofAnyMember(index.segmentsOf));
  const skills = ofAnyMember(index.skillsOf);
  const count = (distance: 1 | 2 | null) => pairs.filter((pair) => pair.distance === distance).length;
  const sum = (of: (parts: PersonParts) => number) => members.reduce((total, parts) => total + of(parts), 0);

  return [
    reason("audience", applies("audience"), { goal: query.goal, sharedCount: segments.shared, totalCount: segments.total }),
    reason("connection", true, { directPairs: count(1), viaPairs: count(2), unconnectedPairs: count(null) }),
    reason("skills", applies("skills"), {
      matchedSkillIds: target.skills === null ? [] : shared(target.skills, skills),
      missingSkillIds: target.skills === null ? [] : without(target.skills, skills),
    }),
    reason("roles", applies("roles"), { matchedRoles: target.roles === null ? [] : shared(target.roles, ofAnyMember(index.rolesOf)) }),
    reason("genre", applies("genre"), {
      sharedCount: target.genres === null ? 0 : overlap(target.genres, ofAnyMember(index.genresOf)).shared,
    }),
    reason("experience", applies("experience"), {
      projectType: target.projectType,
      withExperience: sum((parts) => parts.experience.params.withExperience),
      total: members.length,
      ...(() => {
        const examples = members.flatMap((parts) => parts.experience.params.examples ?? []);
        return examples.length > 0 ? { examples } : {};
      })(),
    }),
    reason("platform", applies("platform"), {
      sharedPlatforms: target.platforms === null ? [] : shared(target.platforms, ofAnyMember(index.platformsOf)),
    }),
    reason("home", applies("home"), { internalCount: sum((parts) => parts.home.params.internalCount), total: members.length }),
  ];
}
