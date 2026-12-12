/*
  The browser side of the API (api.md). Every endpoint calls the Next.js
  routes under /api, backed by PostgreSQL, the Engine and the Model client.
*/
import { decisionAnswerSchema, metaSchema, proposalsAnswerSchema } from "@/shared/api";
import type { Lang } from "@/i18n/messages";
import type { Answer, DecisionAnswer, InterpretAnswer, Meta, Pitch, PitchAnswer, ProposalListStatus } from "@/shared/api";
import type { Opportunity } from "@/shared/opportunity";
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

export async function interpret(text: string, language: Lang): Promise<InterpretAnswer> {
  return post<InterpretAnswer>("/api/ai/interpret", { text, language });
}

export async function getPitch(opportunity: Opportunity, query: Query, dataVersion: number, language: Lang): Promise<Pitch> {
  const data = await post<PitchAnswer>("/api/ai/pitch", { opportunity, query, dataVersion, language });
  return data.pitch;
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
