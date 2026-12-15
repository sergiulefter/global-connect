import { clearProvider, providerSession, unlockHosted } from "@/server/ai/providerSession";
import { modelProviderBodySchema, type ModelProviderAnswer } from "@/shared/aiStatus";
import { ERROR_STATUS, errorBody, type ErrorCode } from "@/shared/errors";

export const dynamic = "force-dynamic";

const failure = (code: ErrorCode, message: string) =>
  Response.json(errorBody(code, message), { status: ERROR_STATUS[code], headers: { "Cache-Control": "no-store" } });

function answer(body: ModelProviderAnswer, cookie?: string) {
  const headers = new Headers({ "Cache-Control": "private, no-store" });
  if (cookie) headers.set("Set-Cookie", cookie);
  return Response.json(body, { headers });
}

export async function GET(request: Request) {
  return answer(providerSession(request));
}

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json" ||
      request.headers.get("sec-fetch-site") === "cross-site") {
    return failure("invalid_request", "Expected a same-site JSON request");
  }
  const body = modelProviderBodySchema.safeParse(await request.json().catch(() => undefined));
  if (!body.success) return failure("invalid_request", "Invalid Model Provider request");
  if (body.data.provider === "local") return answer({ provider: "local" }, clearProvider(request));

  const result = unlockHosted(request, body.data.password ?? "");
  if (result.error) return failure(result.error, "Hosted access was not granted");
  return answer(result.answer, result.cookie);
}
