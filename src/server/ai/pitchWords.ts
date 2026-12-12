import { isMessageKey, translate } from "../../i18n/translate";
import type { ActiveData } from "../../shared/activeData";
import type { Language } from "../../shared/api";

// The names and words the Pitch facts are written with. Every name comes
// from Active Data by id, never from the request.

/** A request that cannot become a Pitch, with the error code of api.md. */
export class PitchRefusal extends Error {
  constructor(
    readonly code: "invalid_request" | "not_found",
    message: string,
  ) {
    super(message);
  }
}

/**
 * ai.md, Job 3: a planned Project is `proposed` or dated after today. The
 * Engine counts it as a shared Project; the Pitch never calls it work done.
 */
export const isPlanned = (project: { status: string; startDate: string }, today: string): boolean =>
  project.status === "proposed" || project.startDate > today;

type Named = { id: string; nameRo: string; nameEn: string };

export type PitchWords = ReturnType<typeof pitchWords>;

export function pitchWords(data: ActiveData, language: Language) {
  const record = <T extends { id: string }>(rows: T[], kind: string, id: string): T => {
    const row = rows.find((r) => r.id === id);
    if (row === undefined) throw new PitchRefusal("invalid_request", `opportunity: ${kind} ${id} is not in Active Data`);
    return row;
  };
  const nameIn = (rows: Named[], kind: string) => (id: string) => {
    const row = record(rows, kind, id);
    return language === "ro" ? row.nameRo : row.nameEn;
  };
  return {
    /** The word for an enum value in the language of the Pitch; the value itself when there is none. */
    word: (group: string, value: string | null): string | null => {
      const key = `enum.${group}.${value}`;
      return value === null ? null : isMessageKey(key) ? translate(language, key) : value;
    },
    record,
    genre: nameIn(data.genres, "Genre"),
    segment: nameIn(data.audienceSegments, "Audience Segment"),
    skill: nameIn(data.skills, "Skill"),
    category: nameIn(data.brandCategories, "Brand Category"),
    /** A Talent that is gone is `not_found`: the card is older than Active Data. */
    talent: (id: string) => {
      const talent = data.talents.find((t) => t.id === id);
      if (talent === undefined) throw new PitchRefusal("not_found", `Talent ${id} is not in Active Data`);
      return talent;
    },
    /** A Project by its title, in quotes: a title may hold commas and full stops. */
    title: (id: string) => `"${record(data.projects, "Project", id).title}"`,
    listed: (items: (string | null)[]) => items.filter((item) => item !== null).join(", ") || "none",
  };
}
