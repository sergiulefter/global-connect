import { getDb } from "@/server/db/client";
import { readStore } from "@/server/db/readStore";
import { draftFromForm, listProposals, storeProposals } from "@/server/proposals/store";
import { proposalBodySchema, proposalListStatusSchema, type ProposalAnswer, type ProposalsAnswer } from "@/shared/api";
import { failure, invalid, refused } from "./respond";

// GET and POST /api/proposals (docs/01-architecture/api.md; overview.md,
// Flow 3). Neither changes Active Data: a Proposal waits for a decision.

export async function GET(request: Request) {
  const status = proposalListStatusSchema.safeParse(new URL(request.url).searchParams.get("status"));
  if (!status.success) return failure("invalid_request", "status: pending or decided");
  try {
    const answer: ProposalsAnswer = { proposals: await listProposals(getDb(), status.data) };
    return Response.json(answer);
  } catch (error) {
    return refused(error, "GET /api/proposals");
  }
}

export async function POST(request: Request) {
  const body = proposalBodySchema.safeParse(await request.json().catch(() => undefined));
  if (!body.success) return invalid(body.error);
  try {
    const db = getDb();
    const draft = draftFromForm(body.data, (await readStore(db)).data);
    const [proposal] = await storeProposals(db, [draft], new Date());
    const answer: ProposalAnswer = { proposal };
    return Response.json(answer);
  } catch (error) {
    return refused(error, "POST /api/proposals");
  }
}
