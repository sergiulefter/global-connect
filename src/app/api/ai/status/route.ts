import { AiError, forRequest, modelStatus } from "@/server/ai/modelClient";
import { ERROR_STATUS, errorBody, type ErrorCode } from "@/shared/errors";

// GET /api/ai/status (docs/01-architecture/api.md). Asked again on every
// request: the answer is whether the models are reachable now, for the
// provider chosen in this browser.
export const dynamic = "force-dynamic";

const failure = (code: ErrorCode, message: string) =>
  Response.json(errorBody(code, message), { status: ERROR_STATUS[code] });

export async function GET(request: Request) {
  try {
    return Response.json(await forRequest(request, modelStatus));
  } catch (error) {
    if (error instanceof AiError) return failure(error.code, error.message);
    return failure("internal", "The status of the models could not be read");
  }
}
