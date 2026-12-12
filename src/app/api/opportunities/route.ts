import { getDb } from "@/server/db/client";
import { readStore } from "@/server/db/readStore";
import { today } from "@/server/today";
import { ERROR_STATUS, errorBody, type ErrorCode } from "@/shared/errors";
import { answerQuery, readQuery } from "./answer";

// POST /api/opportunities (docs/01-architecture/api.md; overview.md, Flow 2).
// Reads the Store on every request, so the answer after an approval is the
// new one. No model call from here, ever.

const failure = (code: ErrorCode, message: string) =>
  Response.json(errorBody(code, message), { status: ERROR_STATUS[code] });

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => undefined);
  const query = readQuery(body);
  if (!query.ok) return failure("invalid_request", query.message);
  try {
    const answer = answerQuery(query.value, await readStore(getDb()), today());
    return answer.ok ? Response.json(answer.value) : failure("invalid_request", answer.message);
  } catch (error) {
    console.error("[api] POST /api/opportunities", error);
    return failure("internal", "The Opportunities could not be calculated");
  }
}
