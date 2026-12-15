import { z } from "zod";

// The error answer of every endpoint: docs/01-architecture/api.md, "Errors".
// The Interface shows the translated text for `errors.{code}`.

export const ERROR_STATUS = {
  invalid_request: 400,
  hosted_denied: 403,
  hosted_limited: 429,
  hosted_disabled: 503,
  not_found: 404,
  already_decided: 409,
  proposal_stale: 409,
  ai_unreachable: 502,
  ai_invalid_output: 502,
  ai_timeout: 504,
  internal: 500,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;
export const errorCodeSchema = z.enum(Object.keys(ERROR_STATUS) as [ErrorCode, ...ErrorCode[]]);

/** The three codes a model call can end with. */
export type AiErrorCode = Extract<ErrorCode, `ai_${string}`>;

export const errorBodySchema = z.strictObject({
  error: z.strictObject({
    code: errorCodeSchema,
    /** English text for developers, never shown to users. */
    message: z.string(),
  }),
});
export type ErrorBody = z.infer<typeof errorBodySchema>;

export const errorBody = (code: ErrorCode, message: string): ErrorBody => ({ error: { code, message } });
