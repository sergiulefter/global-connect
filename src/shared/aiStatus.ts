import { z } from "zod";

// The answer of `GET /api/ai/status` (docs/01-architecture/api.md).

const latency = z.number().int().min(0).nullable();

export const aiStatusSchema = z.strictObject({
  provider: z.enum(["local", "hosted"]),
  /** The model of Interpret. */
  model: z.string(),
  reachable: z.boolean(),
  /** Null when the model did not answer. */
  latencyMs: latency,
  /** The model of Pitch and Extract. The same three values again when it is the model of Interpret. */
  fastModel: z.string(),
  fastReachable: z.boolean(),
  fastLatencyMs: latency,
});
export type AiStatus = z.infer<typeof aiStatusSchema>;

export const modelProviderBodySchema = z.discriminatedUnion("provider", [
  z.strictObject({ provider: z.literal("local") }),
  z.strictObject({ provider: z.literal("hosted"), password: z.string().max(512).optional() }),
]);
export type ModelProviderBody = z.infer<typeof modelProviderBodySchema>;

export const modelProviderAnswerSchema = z.discriminatedUnion("provider", [
  z.strictObject({ provider: z.literal("local") }),
  z.strictObject({ provider: z.literal("hosted"), expiresInMs: z.number().int().positive() }),
]);
export type ModelProviderAnswer = z.infer<typeof modelProviderAnswerSchema>;
