import { weights, type Weights } from "./profiles";
import type { Component, ConnectionPath, Reason, ReasonOf } from "../shared/opportunity";
import type { Query } from "../shared/query";
import { experienceExample } from "./experience";
import { fraction, HALF, ONE, toPoints, ZERO, type Fraction } from "./fraction";
import type { DataIndex } from "./indexData";
import { jaccard, overlap, shared, without } from "./sets";
import type { Target } from "./target";
import {
  audienceValue,
  connectionValue,
  genreValueBetweenTalents,
  platformValue,
} from "./values";

// Step 4 of docs/01-architecture/engine.md for Result Type `people`: one
// Candidate against the Target. Returns the eight Reasons in table order.

/** One component of one Candidate, before it becomes points. `value` null means not applicable. */
export type Part<C extends Component> = { value: Fraction | null; params: ReasonOf<C>["params"] };

/** The components that compare the Candidate alone with the Target: all but `connection`. */
export type PersonParts = { [C in Exclude<Component, "connection">]: Part<C> };

/** The component is named so that the params are checked against it. */
const part = <C extends Component>(_component: C, value: Fraction | null, params: ReasonOf<C>["params"]): Part<C> => ({
  value,
  params,
});

/** A value of null is not applicable: the component counts as a half. */
function toReason<C extends Component>(max: Weights, component: C, { value, params }: Part<C>): ReasonOf<C> {
  const maxPoints = max[component];
  return {
    component,
    points: toPoints(maxPoints, value ?? HALF),
    maxPoints,
    applicable: value !== null,
    params,
  } as ReasonOf<C>;
}

/** A Candidate against the Target, component by component. A group for a Project Anchor takes the mean of these. */
export function personParts(candidateId: string, target: Target, query: Query, index: DataIndex): PersonParts {
  return {
    audience: audience(candidateId, target, query, index),
    skills: skills(candidateId, target, index),
    roles: roles(candidateId, target, index),
    genre: genre(candidateId, target, query, index),
    experience: experience(candidateId, target, query, index),
    platform: platform(candidateId, target, index),
    home: home(candidateId, index),
  };
}

export function scorePerson(
  candidateId: string,
  /** The path to the nearest Talent of the Team; null when the Team is empty. */
  path: ConnectionPath | null,
  target: Target,
  query: Query,
  index: DataIndex,
): Reason[] {
  const max = weights(query.profile, target.projectType);
  const parts = personParts(candidateId, target, query, index);
  return [
    toReason(max, "audience", parts.audience),
    toReason(max, "connection", connection(path, query.connectionPreference)),
    toReason(max, "skills", parts.skills),
    toReason(max, "roles", parts.roles),
    toReason(max, "genre", parts.genre),
    toReason(max, "experience", parts.experience),
    toReason(max, "platform", parts.platform),
    toReason(max, "home", parts.home),
  ];
}

function audience(id: string, target: Target, query: Query, index: DataIndex): Part<"audience"> {
  const { goal } = query;
  if (target.segments === null) {
    return part("audience", null, { goal, sharedCount: 0, totalCount: 0 });
  }
  const mine = index.segmentsOf(id);
  const counts = overlap(mine, target.segments);
  // A Talent with no Audience Segment is not a Talent with a different audience: it is not known.
  const value = mine.size === 0 ? HALF : audienceValue(goal, jaccard(mine, target.segments));
  return part("audience", value, { goal, sharedCount: counts.shared, totalCount: counts.total });
}

function connection(path: ConnectionPath | null, preference: Query["connectionPreference"]): Part<"connection"> {
  const distance = path === null ? undefined : path.distance;
  return part("connection", distance === undefined ? null : connectionValue(distance, preference), {
    directPairs: distance === 1 ? 1 : 0,
    viaPairs: distance === 2 ? 1 : 0,
    unconnectedPairs: distance === null ? 1 : 0,
  });
}

function skills(id: string, target: Target, index: DataIndex): Part<"skills"> {
  if (target.skills === null) {
    return part("skills", null, { matchedSkillIds: [], missingSkillIds: [] });
  }
  const mine = index.skillsOf(id);
  const matchedSkillIds = shared(target.skills, mine);
  return part("skills", fraction(matchedSkillIds.length, target.skills.size), {
    matchedSkillIds,
    missingSkillIds: without(target.skills, mine),
  });
}

function roles(id: string, target: Target, index: DataIndex): Part<"roles"> {
  if (target.roles === null) return part("roles", null, { matchedRoles: [] });
  const matchedRoles = shared(target.roles, index.rolesOf(id));
  return part("roles", matchedRoles.length > 0 ? ONE : ZERO, { matchedRoles });
}

function genre(id: string, target: Target, query: Query, index: DataIndex): Part<"genre"> {
  if (target.genres === null) return part("genre", null, { sharedCount: 0 });
  const mine = index.genresOf(id);
  const sharedCount = overlap(mine, target.genres).shared;
  let value: Fraction;
  if (mine.size === 0) {
    value = HALF;
  } else if (query.anchorType === "talent") {
    value = genreValueBetweenTalents(jaccard(mine, target.genres));
  } else {
    // The share of the Target's Genres that the Candidate has.
    value = fraction(sharedCount, target.genres.size);
  }
  return part("genre", value, { sharedCount });
}

function experience(id: string, target: Target, query: Query, index: DataIndex): Part<"experience"> {
  const { projectType } = target;
  if (projectType === null) {
    return part("experience", null, { projectType: null, withExperience: 0, total: 1 });
  }
  const anchorProjectId = query.anchorType === "project" ? query.anchorId : null;
  const projectId = experienceExample(id, projectType, anchorProjectId, index);
  const experienced = projectId !== null;
  return part("experience", experienced ? ONE : ZERO, {
    projectType,
    withExperience: experienced ? 1 : 0,
    total: 1,
    ...(projectId !== null ? { examples: [{ talentId: id, projectId }] } : {}),
  });
}

function platform(id: string, target: Target, index: DataIndex): Part<"platform"> {
  const mine = index.platformsOf(id);
  if (target.platforms === null || mine.size === 0) {
    return part("platform", null, { sharedPlatforms: [] });
  }
  const sharedPlatforms = shared(mine, target.platforms);
  return part("platform", platformValue(sharedPlatforms.length), { sharedPlatforms });
}

function home(id: string, index: DataIndex): Part<"home"> {
  const internal = !index.talent(id).isExternal;
  return part("home", internal ? ONE : ZERO, { internalCount: internal ? 1 : 0, total: 1 });
}
