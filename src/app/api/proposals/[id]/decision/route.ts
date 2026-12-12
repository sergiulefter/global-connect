import { getDb } from "@/server/db/client";
import { decide } from "@/server/proposals/store";
import { decisionBodySchema } from "@/shared/api";
import { invalid, refused } from "../../respond";

// POST /api/proposals/{id}/decision (docs/01-architecture/api.md). The one
// endpoint that changes Active Data, and only by approving a Proposal.

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const body = decisionBodySchema.safeParse(await request.json().catch(() => undefined));
  if (!body.success) return invalid(body.error);
  try {
    return Response.json(await decide(getDb(), (await params).id, body.data, new Date()));
  } catch (error) {
    return refused(error, "POST /api/proposals/{id}/decision");
  }
}
