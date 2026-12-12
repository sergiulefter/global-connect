import type { Component } from "../shared/opportunity";
import type { Goal } from "../shared/query";
import { complement, equals, fraction, ONE, ZERO, type Fraction } from "./fraction";

// Step 4 of docs/01-architecture/engine.md: the numbers of the score. Each
// function is one rule of that file and knows nothing about Talents, so
// `people` and `groups` use the same rules.

export const MAX_POINTS: Record<Component, number> = {
  audience: 25,
  connection: 20,
  skills: 15,
  roles: 15,
  genre: 10,
  experience: 5,
  platform: 5,
  home: 5,
};

/** audience: what the goal makes of J, the overlap of two sets of Audience Segments. */
export function audienceValue(goal: Goal, j: Fraction): Fraction {
  switch (goal) {
    case "similar_audience":
      return j;
    case "new_audience":
      return complement(j);
    case "balanced":
      // 1 - |2J - 1|: best at half overlap, 0 at none and at full overlap.
      return 2 * j.n <= j.d ? fraction(2 * j.n, j.d) : fraction(2 * (j.d - j.n), j.d);
  }
}

/** connection: a common collaborator is worth more than having worked together already. */
export function connectionValue(distance: 1 | 2 | null): Fraction {
  if (distance === 1) return fraction(3, 5);
  if (distance === 2) return ONE;
  return fraction(1, 5);
}

/** genre, between two Talents: some Genres in common, but not all, is best. */
export function genreValueBetweenTalents(j: Fraction): Fraction {
  if (equals(j, ZERO)) return fraction(3, 10);
  if (equals(j, ONE)) return fraction(3, 5);
  return ONE;
}

/** platform: both sides have Platforms; they share at least one, or none. */
export const platformValue = (sharedCount: number): Fraction =>
  sharedCount > 0 ? ONE : fraction(3, 10);
