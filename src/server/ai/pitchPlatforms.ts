import type { ActiveData } from "../../shared/activeData";
import type { PitchBody } from "../../shared/api";
import { platformSchema, type Platform } from "../../shared/enums";
import { pitchWords } from "./pitchWords";

// The Platforms the idea of a Pitch may name (docs/01-architecture/ai.md,
// Job 3). A Platform reaches the model only through the `platform` Reason
// when both sides share one, so without this list a Brand, Genre or Segment
// card has none to name, and the model invents one.

/**
 * The first of four lists that is not empty: the Platforms of the Query that
 * a member is on, those the `platform` Reason found in common, those of the
 * members, those of a Talent or Project Anchor. Empty when all four are.
 */
export function ideaPlatforms(body: PitchBody, data: ActiveData): Platform[] {
  const { opportunity, query } = body;
  const of = (talentId: string) => data.talentPlatforms.filter((l) => l.talentId === talentId).map((l) => l.platform);
  const members = opportunity.members.flatMap((member) => of(member.id));
  const shared = opportunity.reasons.flatMap((r) => (r.component === "platform" && r.applicable ? r.params.sharedPlatforms : []));
  const anchor =
    query.anchorType === "talent" && query.anchorId !== null
      ? of(query.anchorId)
      : query.anchorType === "project"
        ? data.projectPlatforms.filter((l) => l.projectId === query.anchorId).map((l) => l.platform)
        : [];
  const lists = [query.platforms.filter((platform) => members.includes(platform)), shared, members, anchor];
  const first = lists.find((list) => list.length > 0) ?? [];
  // In the order of the enum: the same card always gives the same line.
  return platformSchema.options.filter((platform) => first.includes(platform));
}

/** The same list as the words the model reads and writes: "YouTube", "TV". */
export function ideaPlatformNames(body: PitchBody, data: ActiveData): string[] {
  const w = pitchWords(data, body.language);
  return ideaPlatforms(body, data).map((platform) => w.word("platform", platform) ?? platform);
}
