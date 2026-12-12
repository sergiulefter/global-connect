import { getDb } from "@/server/db/client";
import { readStore } from "@/server/db/readStore";
import { failure, routeId } from "../../pageParts";
import { buildBrandPage } from "./brandPage";

// GET /api/brands/{id} (docs/01-architecture/api.md; overview.md, Flow 4).
// Read from the Store on every request, in one snapshot.
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = await routeId(params);
  if (id instanceof Response) return id;
  try {
    const page = buildBrandPage(id, (await readStore(getDb())).data);
    return page === null ? failure("not_found", `Brand ${id} is not in Active Data`) : Response.json(page);
  } catch (error) {
    console.error("[api] GET /api/brands/{id}", error);
    return failure("internal", "The Brand could not be read from the Store");
  }
}
