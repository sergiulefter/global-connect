import type { z } from "zod";
import { ProposalRefusal } from "@/server/proposals/change";
import { ERROR_STATUS, errorBody, type ErrorCode } from "@/shared/errors";

// What the Proposal endpoints share: the error answer of api.md.

export const failure = (code: ErrorCode, message: string) =>
  Response.json(errorBody(code, message), { status: ERROR_STATUS[code] });

/** The problems of a body, as one `invalid_request`. */
export const invalid = (error: z.ZodError) =>
  failure("invalid_request", error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "));

/** A refusal keeps its code; anything else is `internal`, with the cause in the server log only. */
export function refused(error: unknown, endpoint: string) {
  if (error instanceof ProposalRefusal) return failure(error.code, error.message);
  console.error(`[api] ${endpoint}`, error);
  return failure("internal", "The request could not be completed");
}
