import { runEngine } from "@/engine/engine";
import type { StoreContent } from "@/server/db/readStore";
import type { ActiveData } from "@/shared/activeData";
import { opportunitiesBodySchema, type Anchor, type Answer } from "@/shared/api";
import { findUnknownQueryIds, parseQuery, type Query } from "@/shared/query";

// POST /api/opportunities without the Store and the clock: body in, answer
// out. The route gives it what it read; a test gives it what it likes.

export type Checked<T> = { ok: true; value: T } | { ok: false; message: string };

/** The body to a complete Query: defaults first, then the rules a Query can be checked against alone. */
export function readQuery(body: unknown): Checked<Query> {
  const parsedBody = opportunitiesBodySchema.safeParse(body);
  if (!parsedBody.success) {
    const issues = parsedBody.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`);
    return { ok: false, message: issues.join("; ") };
  }
  const parsed = parseQuery(parsedBody.data.query);
  if (!parsed.success) return { ok: false, message: parsed.issues.join("; ") };
  return { ok: true, value: parsed.query };
}

/** The Anchor as the Interface names it. A Genre or an Audience Segment has two names: `nameRo` is the one. */
function anchorOf(query: Query, data: ActiveData): Anchor | null {
  const { anchorType: type, anchorId: id } = query;
  if (type === null || id === null) return null;
  const names: Record<typeof type, () => string | undefined> = {
    talent: () => data.talents.find((t) => t.id === id)?.name,
    project: () => data.projects.find((p) => p.id === id)?.title,
    brand: () => data.brands.find((b) => b.id === id)?.name,
    genre: () => data.genres.find((g) => g.id === id)?.nameRo,
    segment: () => data.audienceSegments.find((s) => s.id === id)?.nameRo,
  };
  // Rule 7 was checked before: the Anchor exists.
  return { type, id, name: names[type]() ?? "" };
}

/** Rule 7, then the Engine. The model is not part of this: the answer is the Engine's alone. */
export function answerQuery(query: Query, store: Pick<StoreContent, "data" | "dataVersion">, today: string): Checked<Answer> {
  const unknownIds = findUnknownQueryIds(query, store.data);
  if (unknownIds.length > 0) {
    return { ok: false, message: `rule 7: not in Active Data: ${unknownIds.join(", ")}` };
  }
  const result = runEngine(query, store.data, today);
  const hasPeriod = Boolean(query.periodStart && query.periodEnd);
  const withUnavailability = hasPeriod ? new Set(store.data.unavailability.map((u) => u.talentId)) : null;
  const availabilityKnown = hasPeriod
    ? result.opportunities.length > 0 &&
      result.opportunities.every((o) => o.members.every((m) => withUnavailability!.has(m.id)))
    : undefined;
  return {
    ok: true,
    value: {
      query,
      dataVersion: store.dataVersion,
      warnings: result.warnings,
      hidden: result.hidden,
      anchor: anchorOf(query, store.data),
      opportunities: result.opportunities,
      ...(availabilityKnown !== undefined && { availabilityKnown }),
      ...(result.ideaFormats && { ideaFormats: result.ideaFormats }),
      ...(result.capacity && { capacity: result.capacity }),
      ...(result.positionIssue && { positionIssue: result.positionIssue }),
      ...(result.projectFacts && { projectFacts: result.projectFacts }),
      ...(result.facts ? { facts: result.facts } : {}),
    },
  };
}
