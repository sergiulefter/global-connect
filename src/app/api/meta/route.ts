import { readMeta } from "@/server/db/activeData";
import { getDb } from "@/server/db/client";
import { ERROR_STATUS, errorBody, type ErrorCode } from "@/shared/errors";

// GET /api/meta (docs/01-architecture/api.md). Reads live approved metadata
// and pending Proposal count from the Store on every request.
export const dynamic = "force-dynamic";

const failure = (code: ErrorCode, message: string) =>
  Response.json(errorBody(code, message), { status: ERROR_STATUS[code] });

export async function GET() {
  try {
    return Response.json(await readMeta(getDb()));
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Could not read metadata from the Store";
    return failure("internal", detail);
  }
}
