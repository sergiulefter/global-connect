import { z } from "zod";
import { runEngine } from "@/engine/engine";
import { anchorSummary, readActiveData } from "@/server/db/activeData";
import { getDb } from "@/server/db/client";
import type { Answer } from "@/shared/api";
import { ERROR_STATUS, errorBody, type ErrorCode } from "@/shared/errors";
import { findUnknownQueryIds, parseQuery } from "@/shared/query";

// POST /api/opportunities (docs/01-architecture/api.md). Validates the Query,
// reads Active Data from the Store and runs the deterministic Engine. Never
// calls any AI model.
export const dynamic = "force-dynamic";

const requestSchema = z.strictObject({ query: z.unknown() });

const failure = (code: ErrorCode, message: string) =>
  Response.json(errorBody(code, message), { status: ERROR_STATUS[code] });

/** Today's calendar date (`YYYY-MM-DD`) in the laptop's local timezone. */
function localToday(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return failure("invalid_request", "Request body must be valid JSON");
  }

  const envelope = requestSchema.safeParse(rawBody);
  if (!envelope.success) {
    return failure("invalid_request", "Body must be an object containing only `query`");
  }

  const parsed = parseQuery(envelope.data.query);
  if (!parsed.success) {
    return failure("invalid_request", parsed.issues.join("; "));
  }

  try {
    const { data, dataVersion } = await readActiveData(getDb());
    const unknownIds = findUnknownQueryIds(parsed.query, data);
    if (unknownIds.length > 0) {
      return failure("invalid_request", `Unknown ids in query: ${unknownIds.join(", ")}`);
    }

    const result = runEngine(parsed.query, data, localToday());
    const answer: Answer = {
      query: parsed.query,
      dataVersion,
      warnings: result.warnings,
      hidden: result.hidden,
      anchor: anchorSummary(parsed.query, data),
      opportunities: result.opportunities,
    };
    return Response.json(answer);
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Could not calculate opportunities";
    return failure("internal", detail);
  }
}
