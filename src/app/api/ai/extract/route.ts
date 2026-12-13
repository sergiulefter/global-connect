import { extractFromStore } from "@/server/ai/extract";
import { AiError, callModel, forRequest } from "@/server/ai/modelClient";
import { getDb } from "@/server/db/client";
import { readStore } from "@/server/db/readStore";
import { storeProposals } from "@/server/proposals/store";
import { today } from "@/server/today";
import { extractBodySchema, type ProposalsAnswer } from "@/shared/api";
import { ERROR_STATUS, errorBody, type ErrorCode } from "@/shared/errors";

// POST /api/ai/extract (docs/01-architecture/api.md; overview.md, Flow 3).
// Stores pending Proposals and nothing else: Active Data changes only when
// a person approves one.

const failure = (code: ErrorCode, message: string) =>
  Response.json(errorBody(code, message), { status: ERROR_STATUS[code] });

export async function POST(request: Request) {
  const body = extractBodySchema.safeParse(await request.json().catch(() => undefined));
  if (!body.success) {
    const issues = body.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`);
    return failure("invalid_request", issues.join("; "));
  }
  try {
    const db = getDb();
    const drafts = await forRequest(request, () =>
      extractFromStore(body.data.text, body.data.language, () => readStore(db), today(), callModel),
    );
    const answer: ProposalsAnswer = { proposals: await storeProposals(db, drafts, new Date()) };
    return Response.json(answer);
  } catch (error) {
    if (error instanceof AiError) return failure(error.code, error.message);
    console.error("[api] POST /api/ai/extract", error);
    return failure("internal", "The text could not be read");
  }
}
