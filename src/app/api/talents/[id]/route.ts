import { getDb } from "@/server/db/client";
import { readStoreWithPending } from "@/server/proposals/store";
import { failure, routeId } from "../../pageParts";
import { today } from "@/server/today";
import { buildTalentPage } from "./talentPage";

// GET /api/talents/{id} (docs/01-architecture/api.md; overview.md, Flow 4).
// Read from the Store on every request, with the pending Proposals in the
// same snapshot.
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = await routeId(params);
  if (id instanceof Response) return id;
  try {
    const { data, pending } = await readStoreWithPending(getDb());
    const page = buildTalentPage(id, data, pending, today());
    return page === null ? failure("not_found", `Talent ${id} is not in Active Data`) : Response.json(page);
  } catch (error) {
    console.error("[api] GET /api/talents/{id}", error);
    return failure("internal", "The Talent could not be read from the Store");
  }
}
