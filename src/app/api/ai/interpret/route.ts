import { interpret } from "@/server/ai/interpret";
import { AiError, callModel } from "@/server/ai/modelClient";
import { getDb } from "@/server/db/client";
import { readStore } from "@/server/db/readStore";
import { today } from "@/server/today";
import { interpretBodySchema } from "@/shared/api";
import { ERROR_STATUS, errorBody, type ErrorCode } from "@/shared/errors";

// POST /api/ai/interpret (docs/01-architecture/api.md; overview.md, Flow 1).
// Returns a Query, never Opportunities: the Interface runs it with Flow 2.

const failure = (code: ErrorCode, message: string) =>
  Response.json(errorBody(code, message), { status: ERROR_STATUS[code] });

export async function POST(request: Request) {
  const body = interpretBodySchema.safeParse(await request.json().catch(() => undefined));
  if (!body.success) {
    const issues = body.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`);
    return failure("invalid_request", issues.join("; "));
  }
  try {
    const { data } = await readStore(getDb());
    return Response.json(await interpret(body.data.text, data, today(), callModel));
  } catch (error) {
    if (error instanceof AiError) return failure(error.code, error.message);
    console.error("[api] POST /api/ai/interpret", error);
    return failure("internal", "The question could not be interpreted");
  }
}
