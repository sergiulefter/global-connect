import { AiError, callModel, forRequest } from "@/server/ai/modelClient";
import { pitch } from "@/server/ai/pitch";
import { PitchRefusal } from "@/server/ai/pitchFacts";
import { getDb } from "@/server/db/client";
import { readStore } from "@/server/db/readStore";
import { today } from "@/server/today";
import { pitchBodySchema } from "@/shared/api";
import { ERROR_STATUS, errorBody, type ErrorCode } from "@/shared/errors";

// POST /api/ai/pitch (docs/01-architecture/api.md; overview.md, Flow 5).

const failure = (code: ErrorCode, message: string) =>
  Response.json(errorBody(code, message), { status: ERROR_STATUS[code] });

export async function POST(request: Request) {
  const body = pitchBodySchema.safeParse(await request.json().catch(() => undefined));
  if (!body.success) {
    const issues = body.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`);
    return failure("invalid_request", issues.slice(0, 5).join("; "));
  }
  try {
    const store = await readStore(getDb());
    const answer = await forRequest(request, () => pitch(body.data, store, today(), callModel));
    if ((await readStore(getDb())).dataVersion !== store.dataVersion) {
      return failure("invalid_request", "Active Data changed. Run the Query again before requesting a Pitch.");
    }
    return Response.json(answer);
  } catch (error) {
    if (error instanceof PitchRefusal || error instanceof AiError) return failure(error.code, error.message);
    console.error("[api] POST /api/ai/pitch", error);
    return failure("internal", "The Pitch could not be written");
  }
}
