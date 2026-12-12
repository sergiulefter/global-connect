import { AiError, chooseProvider, currentProvider } from "@/server/ai/modelClient";
import { modelProviderBodySchema } from "@/shared/aiStatus";
import { ERROR_STATUS, errorBody, type ErrorCode } from "@/shared/errors";

// GET and POST /api/ai/provider: which provider every AI job uses, local or
// hosted. Chosen from a hidden control in the header (Alt + click on the AI
// Switch); kept in memory until the server restarts, then MODEL_PROVIDER again.
export const dynamic = "force-dynamic";

const failure = (code: ErrorCode, message: string) =>
  Response.json(errorBody(code, message), { status: ERROR_STATUS[code] });

export async function GET() {
  try {
    return Response.json({ provider: currentProvider() });
  } catch (error) {
    if (error instanceof AiError) return failure(error.code, error.message);
    return failure("internal", "The model provider could not be read");
  }
}

export async function POST(request: Request) {
  const body = modelProviderBodySchema.safeParse(await request.json().catch(() => undefined));
  if (!body.success) return failure("invalid_request", "provider: local or hosted");
  return Response.json({ provider: chooseProvider(body.data.provider) });
}
