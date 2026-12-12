import { getDb } from "@/server/db/client";
import { readStore } from "@/server/db/readStore";
import { failure, routeId } from "../../pageParts";
import { buildProjectPage } from "./projectPage";

// GET /api/projects/{id} (docs/01-architecture/api.md; overview.md, Flow 4).
// Read from the Store on every request, in one snapshot.
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = await routeId(params);
  if (id instanceof Response) return id;
  try {
    const page = buildProjectPage(id, (await readStore(getDb())).data);
    return page === null ? failure("not_found", `Project ${id} is not in Active Data`) : Response.json(page);
  } catch (error) {
    console.error("[api] GET /api/projects/{id}", error);
    return failure("internal", "The Project could not be read from the Store");
  }
}
