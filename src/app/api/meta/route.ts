import { getDb } from "@/server/db/client";
import { readMeta } from "@/server/db/readMeta";
import { ERROR_STATUS, errorBody } from "@/shared/errors";
import { buildMeta } from "./meta";

// GET /api/meta (docs/01-architecture/api.md). Read from the Store on every
// request: the lists and the Data Version change with each approval.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(buildMeta(await readMeta(getDb())), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[api] GET /api/meta", error);
    return Response.json(errorBody("internal", "The lists could not be read from the Store"), {
      status: ERROR_STATUS.internal,
    });
  }
}
