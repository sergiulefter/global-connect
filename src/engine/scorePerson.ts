import type { Component, ConnectionPath, Reason, ReasonOf } from "../shared/opportunity";
import type { Query } from "../shared/query";
import { hasExperience } from "./experience";
import { fraction, HALF, ONE, toPoints, ZERO, type Fraction } from "./fraction";
import type { DataIndex } from "./indexData";
import { jaccard, overlap, shared, without } from "./sets";
import type { Target } from "./target";
import {
  audienceValue,
  connectionValue,
  genreValueBetweenTalents,
  MAX_POINTS,
  platformValue,
} from "./values";

// Step 4 of docs/01-architecture/engine.md for Result Type `people`: one
// Candidate against the Target. Returns the eight Reasons in table order.

/** `value` null means not applicable: the component counts as a half. */
function reason<C extends Component>(
  component: C,
  value: Fraction | null,
  params: ReasonOf<C>["params"],
): ReasonOf<C> {
  const maxPoints = MAX_POINTS[component];
  return {
    component,
    points: toPoints(maxPoints, value ?? HALF),
    maxPoints,
    applicable: value !== null,
    params,
  } as ReasonOf<C>;
}

export function scorePerson(
  candidateId: string,
  /** The path to the nearest Talent of the Team; null when the Team is empty. */
  path: ConnectionPath | null,
  target: Target,
  query: Query,
  index: DataIndex,
): Reason[] {
  return [
    audience(candidateId, target, query, index),
    connection(path),
    skills(candidateId, target, index),
    roles(candidateId, target, index),
    genre(candidateId, target, query, index),
    experience(candidateId, target, query, index),
    platform(candidateId, target, index),
    home(candidateId, index),
  ];
}

function audience(id: string, target: Target, query: Query, index: DataIndex): ReasonOf<"audience"> {
  const { goal } = query;
  if (target.segments === null) {
    return reason("audience", null, { goal, sharedCount: 0, totalCount: 0 });
  }
  const mine = index.segmentsOf(id);
  const counts = overlap(mine, target.segments);
  // A Talent with no Audience Segment is not a Talent with a different audience: it is not known.
  const value = mine.size === 0 ? HALF : audienceValue(goal, jaccard(mine, target.segments));
  return reason("audience", value, { goal, sharedCount: counts.shared, totalCount: counts.total });
}

function connection(path: ConnectionPath | null): ReasonOf<"connection"> {
  const distance = path === null ? undefined : path.distance;
  return reason("connection", distance === undefined ? null : connectionValue(distance), {
    directPairs: distance === 1 ? 1 : 0,
    viaPairs: distance === 2 ? 1 : 0,
    unconnectedPairs: distance === null ? 1 : 0,
  });
}

function skills(id: string, target: Target, index: DataIndex): ReasonOf<"skills"> {
  if (target.skills === null) {
    return reason("skills", null, { matchedSkillIds: [], missingSkillIds: [] });
  }
  const mine = index.skillsOf(id);
  const matchedSkillIds = shared(target.skills, mine);
  return reason("skills", fraction(matchedSkillIds.length, target.skills.size), {
    matchedSkillIds,
    missingSkillIds: without(target.skills, mine),
  });
}

function roles(id: string, target: Target, index: DataIndex): ReasonOf<"roles"> {
  if (target.roles === null) return reason("roles", null, { matchedRoles: [] });
  const matchedRoles = shared(target.roles, index.rolesOf(id));
  return reason("roles", matchedRoles.length > 0 ? ONE : ZERO, { matchedRoles });
}

function genre(id: string, target: Target, query: Query, index: DataIndex): ReasonOf<"genre"> {
  if (target.genres === null) return reason("genre", null, { sharedCount: 0 });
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
  return reason("genre", value, { sharedCount });
}

function experience(id: string, target: Target, query: Query, index: DataIndex): ReasonOf<"experience"> {
  const { projectType } = target;
  if (projectType === null) {
    return reason("experience", null, { projectType: null, withExperience: 0, total: 1 });
  }
  const anchorProjectId = query.anchorType === "project" ? query.anchorId : null;
  const experienced = hasExperience(id, projectType, anchorProjectId, index);
  return reason("experience", experienced ? ONE : ZERO, {
    projectType,
    withExperience: experienced ? 1 : 0,
    total: 1,
  });
}

function platform(id: string, target: Target, index: DataIndex): ReasonOf<"platform"> {
  const mine = index.platformsOf(id);
  if (target.platforms === null || mine.size === 0) {
    return reason("platform", null, { sharedPlatforms: [] });
  }
  const sharedPlatforms = shared(mine, target.platforms);
  return reason("platform", platformValue(sharedPlatforms.length), { sharedPlatforms });
}

function home(id: string, index: DataIndex): ReasonOf<"home"> {
  const internal = !index.talent(id).isExternal;
  return reason("home", internal ? ONE : ZERO, { internalCount: internal ? 1 : 0, total: 1 });
}
