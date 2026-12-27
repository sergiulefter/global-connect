/*
  The browser side of the API (api.md). Every endpoint calls the Next.js
  routes under /api, backed by PostgreSQL, the Engine and the Model client.
*/
import type { z } from "zod";
import { errorBodySchema } from "@/shared/errors";
import { waitForPreparation } from "./preparation";
import { answerSchema, decisionAnswerSchema, interpretAnswerSchema, metaSchema, pitchAnswerSchema, proposalsAnswerSchema } from "@/shared/api";
import type { Lang } from "@/i18n/messages";
import type { Answer, DecisionAnswer, InterpretAnswer, Meta, PitchBody, ProposalListStatus } from "@/shared/api";
import type { Opportunity } from "@/shared/opportunity";
import { projectPageSchema, talentPageSchema } from "@/shared/pages";
import type { Proposal, ProposalValues } from "@/shared/proposal";
import type { Query } from "@/shared/query";

export class ApiError extends Error {
  constructor(public code: string, public uncertain = false) {
    super(code);
  }
}

// A user can stop waiting without cancelling the same work for another
// caller. Bound both the response headers and a stalled response body.
async function request<T>(url: string, schema: z.ZodType<T>, body?: unknown, signal?: AbortSignal): Promise<T> {
  const ai = url.startsWith("/api/ai/");
  const deadline = (ms: number) => AbortSignal.any([AbortSignal.timeout(ms), ...(signal ? [signal] : [])]);
  let active = deadline(ai ? 90000 : 30000);
  let sent = false;
  try {
    const waiting = ai && waitForPreparation(active);
    if (waiting) {
      await waiting;
      active = deadline(90000);
    }
    active.throwIfAborted();
    sent = true;
    const res = await fetch(url, {
      signal: active, cache: "no-store",
      ...(body !== undefined && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
    const timeout = [408, 504, 524].includes(res.status);
    if (ai && res.headers.get("content-type")?.toLowerCase().includes("text/html")) {
      throw new ApiError(timeout ? "ai_timeout" : "ai_unreachable", true);
    }
    const data: unknown = await res.json().catch(() => null);
    active.throwIfAborted();
    if (!res.ok) {
      const known = errorBodySchema.safeParse(data);
      if (known.success) throw new ApiError(known.data.error.code, known.data.error.code === "internal");
      if (ai && timeout) throw new ApiError("ai_timeout", true);
      if (res.status === 404 && !ai) throw new ApiError("not_found");
      throw new ApiError(ai ? "ai_unreachable" : "internal", true);
    }
    const result = schema.safeParse(data);
    if (!result.success) {
      const code = data === null ? "ai_unreachable" : "ai_invalid_output";
      throw new ApiError(ai ? code : "internal", true);
    }
    return result.data;
  } catch (error) {
    if (signal?.aborted) throw signal.reason;
    if (error instanceof ApiError) throw error;
    if (!ai) throw new ApiError("internal");
    throw new ApiError(active.aborted ? "ai_timeout" : "ai_unreachable", sent);
  }
}

export async function getMeta(): Promise<Meta> {
  return request("/api/meta", metaSchema);
}

export async function getOpportunities(query: Query): Promise<Answer> {
  return request("/api/opportunities", answerSchema, { query });
}

export async function getAnchorDetails(type: "talent" | "project", id: string, signal: AbortSignal) {
  const url = `/api/${type === "talent" ? "talents" : "projects"}/${encodeURIComponent(id)}`;
  const details = type === "talent" ? await request(url, talentPageSchema, undefined, signal)
    : await request(url, projectPageSchema, undefined, signal);
  if (details.id !== id) throw new ApiError("invalid_request");
  return details;
}

/** `current`: the Query on screen, which the question may refine. */
export async function interpret(text: string, language: Lang, current?: Query, signal?: AbortSignal): Promise<InterpretAnswer> {
  return request("/api/ai/interpret", interpretAnswerSchema, { text, language, ...(current ? { current } : {}) }, signal);
}

/** `revise`: the idea on screen and the request, for a new version of it. */
export async function getPitch(
  opportunity: Opportunity,
  query: Query,
  dataVersion: number,
  language: Lang,
  revise?: PitchBody["revise"],
  signal?: AbortSignal,
) {
  const { pitch, constraints = [] } = await request("/api/ai/pitch", pitchAnswerSchema,
    { opportunity, query, dataVersion, language, ...(revise ? { revise } : {}) }, signal);
  return { pitch, constraints };
}

export async function getProposals(status: ProposalListStatus): Promise<Proposal[]> {
  return (await request(`/api/proposals?status=${status}`, proposalsAnswerSchema)).proposals;
}

/** Approve (optionally with edited values) or reject one Proposal. */
export async function decideProposal(id: string, decision: "approve" | "reject", language: Lang, after?: ProposalValues): Promise<DecisionAnswer> {
  return request(`/api/proposals/${encodeURIComponent(id)}/decision`, decisionAnswerSchema, { decision, language, ...(after ? { after } : {}) });
}

/** The Edit Box text to pending Proposals (AI job Extract). */
export async function extract(text: string, language: Lang): Promise<Proposal[]> {
  return (await request("/api/ai/extract", proposalsAnswerSchema, { text, language })).proposals;
}
