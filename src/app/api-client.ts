/*
  The browser side of the API (api.md). Every endpoint calls the Next.js
  routes under /api, backed by PostgreSQL, the Engine and the Model client.
*/
import { decisionAnswerSchema, interpretAnswerSchema, metaSchema, pitchAnswerSchema, proposalsAnswerSchema } from "@/shared/api";
import type { Lang } from "@/i18n/messages";
import type { Answer, DecisionAnswer, InterpretAnswer, Meta, PitchBody, ProposalListStatus } from "@/shared/api";
import type { Opportunity } from "@/shared/opportunity";
import { projectPageSchema, talentPageSchema } from "@/shared/pages";
import type { Proposal, ProposalValues } from "@/shared/proposal";
import type { Query } from "@/shared/query";

export class ApiError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.error?.code ?? "internal");
  return data as T;
}

export async function getMeta(): Promise<Meta> {
  const res = await fetch("/api/meta", { cache: "no-store" });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.error?.code ?? "internal");
  return metaSchema.parse(data);
}

export async function getOpportunities(query: Query): Promise<Answer> {
  return post<Answer>("/api/opportunities", { query });
}

export async function getAnchorDetails(type: "talent" | "project", id: string, signal: AbortSignal) {
  const res = await fetch(`/api/${type}s/${encodeURIComponent(id)}`, { cache: "no-store", signal });
  if (!res.ok) throw new ApiError(res.status === 404 ? "not_found" : "internal");
  const schema = type === "talent" ? talentPageSchema : projectPageSchema;
  const details = schema.parse(await res.json());
  if (details.id !== id) throw new ApiError("invalid_request");
  return details;
}

/** `current`: the Query on screen, which the question may refine. */
export async function interpret(text: string, language: Lang, current?: Query): Promise<InterpretAnswer> {
  const data = await post<unknown>("/api/ai/interpret", { text, language, ...(current ? { current } : {}) });
  return interpretAnswerSchema.parse(data);
}

/** `revise`: the idea on screen and the request, for a new version of it. */
export async function getPitch(
  opportunity: Opportunity,
  query: Query,
  dataVersion: number,
  language: Lang,
  revise?: PitchBody["revise"],
) {
  const data = await post<unknown>("/api/ai/pitch", { opportunity, query, dataVersion, language, ...(revise ? { revise } : {}) });
  const { pitch, constraints = [] } = pitchAnswerSchema.parse(data);
  return { pitch, constraints };
}

export async function getProposals(status: ProposalListStatus): Promise<Proposal[]> {
  const res = await fetch(`/api/proposals?status=${status}`, { cache: "no-store" });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.error?.code ?? "internal");
  return proposalsAnswerSchema.parse(data).proposals;
}

/** Approve (optionally with edited values) or reject one Proposal. */
export async function decideProposal(id: string, decision: "approve" | "reject", language: Lang, after?: ProposalValues): Promise<DecisionAnswer> {
  const data = await post<unknown>(`/api/proposals/${encodeURIComponent(id)}/decision`, { decision, language, ...(after ? { after } : {}) });
  return decisionAnswerSchema.parse(data);
}

/** The Edit Box text to pending Proposals (AI job Extract). */
export async function extract(text: string, language: Lang): Promise<Proposal[]> {
  const data = await post<unknown>("/api/ai/extract", { text, language });
  return proposalsAnswerSchema.parse(data).proposals;
}
