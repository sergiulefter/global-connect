import { getDb } from "@/server/db/client";
import { readStore } from "@/server/db/readStore";
import { ERROR_STATUS, errorBody } from "@/shared/errors";
import { buildMeta } from "./meta";

// GET /api/meta (docs/01-architecture/api.md). Read from the Store on every
// request: the lists and the Data Version change with each approval.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(buildMeta(await readStore(getDb())));
  } catch (error) {
    console.error("[api] GET /api/meta", error);
    return Response.json(errorBody("internal", "The lists could not be read from the Store"), {
      status: ERROR_STATUS.internal,
    });
  }
}
