import type { Platform, ProjectType, Role } from "../shared/enums";
import type { Query } from "../shared/query";
import type { DataIndex } from "./indexData";
import { sorted } from "./sets";

// Step 1 of docs/01-architecture/engine.md: the Target, built once from the
// Anchor. Each branch below is one column of the Target table.

/**
 * What a Candidate is compared with. `null` means not set: the Anchor does
 * not provide that part. That is the "–" of the table, and also a part the
 * Anchor has but with nothing in it (a Talent with no Audience Segment, a
 * Project that needs no Skill). Decided by the team lead on 12 December 2026:
 * an empty list is not set, as engine.md already says for Platform.
 */
export type Target = {
  genres: ReadonlySet<string> | null;
  segments: ReadonlySet<string> | null;
  platforms: ReadonlySet<Platform> | null;
  skills: ReadonlySet<string> | null;
  roles: ReadonlySet<Role> | null;
  /** The Talents already attached to the Anchor, ascending. Empty when the Anchor has none. */
  team: readonly string[];
  brandId: string | null;
  projectType: ProjectType | null;
  budget: number | null;
};

/** An empty list is not set. */
const provided = <T>(set: ReadonlySet<T>): ReadonlySet<T> | null => (set.size > 0 ? set : null);

const NOTHING: Target = {
  genres: null,
  segments: null,
  platforms: null,
  skills: null,
  roles: null,
  team: [],
  brandId: null,
  projectType: null,
  budget: null,
};

function fromAnchor(query: Query, index: DataIndex): Target {
  const id = query.anchorId;
  if (query.anchorType === null || id === null) return NOTHING;

  switch (query.anchorType) {
    case "talent": {
      index.talent(id); // an unknown id must fail here, not give an empty answer
      return {
        ...NOTHING,
        genres: provided(index.genresOf(id)),
        segments: provided(index.segmentsOf(id)),
        platforms: provided(index.platformsOf(id)),
        team: [id],
      };
    }
    case "project": {
      const project = index.project(id);
      return {
        genres: provided(index.projectGenres(id)),
        segments: provided(index.projectSegments(id)),
        platforms: provided(index.projectPlatforms(id)),
        skills: provided(index.projectSkills(id)),
        roles: provided(index.projectRoles(id)),
        team: sorted(index.talentsOn(id)),
        brandId: project.brandId,
        projectType: project.type,
        budget: project.budget,
      };
    }
    case "brand": {
      index.brand(id);
      return {
        ...NOTHING,
        segments: provided(index.brandSegments(id)),
        brandId: id,
        projectType: "brand_campaign",
      };
    }
    case "genre":
      return { ...NOTHING, genres: new Set([id]) };
    case "segment":
      return { ...NOTHING, segments: new Set([id]) };
  }
}

export function buildTarget(query: Query, index: DataIndex): Target {
  const target = fromAnchor(query, index);
  return {
    ...target,
    // The Query's own projectType and budget replace the Anchor's.
    projectType: query.projectType ?? target.projectType,
    budget: query.budget ?? target.budget,
  };
}
