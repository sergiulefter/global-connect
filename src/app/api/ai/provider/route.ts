import { AiError, currentProvider, forRequest, PROVIDER_COOKIE } from "@/server/ai/modelClient";
import { modelProviderBodySchema } from "@/shared/aiStatus";
import { ERROR_STATUS, errorBody, type ErrorCode } from "@/shared/errors";

// GET and POST /api/ai/provider: which provider every AI job uses, local or
// hosted. Chosen in the header; kept in a cookie of the browser, so each
// request carries it to whichever server instance answers. Without the
// cookie, MODEL_PROVIDER decides.
export const dynamic = "force-dynamic";

/** Thirty days: long enough for every rehearsal and the presentation. */
const KEEP_SECONDS = 60 * 60 * 24 * 30;

const failure = (code: ErrorCode, message: string) =>
  Response.json(errorBody(code, message), { status: ERROR_STATUS[code] });

export async function GET(request: Request) {
  try {
    return Response.json({ provider: await forRequest(request, async () => currentProvider()) });
  } catch (error) {
    if (error instanceof AiError) return failure(error.code, error.message);
    return failure("internal", "The model provider could not be read");
  }
}

export async function POST(request: Request) {
  const body = modelProviderBodySchema.safeParse(await request.json().catch(() => undefined));
  if (!body.success) return failure("invalid_request", "provider: local or hosted");
  const { provider } = body.data;
  return Response.json(
    { provider },
    { headers: { "Set-Cookie": `${PROVIDER_COOKIE}=${provider}; Path=/; Max-Age=${KEEP_SECONDS}; SameSite=Lax; HttpOnly` } },
  );
}
