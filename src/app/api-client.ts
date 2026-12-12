/*
  The browser side of the API (api.md). /api/meta and /api/opportunities call
  the real Next.js routes backed by PostgreSQL and the Engine. Only the AI
  endpoints (/api/ai/interpret, /api/ai/pitch) still use the temporary
  stand-in until those routes land.
*/
import type { Lang } from "@/i18n/messages";
import type { Answer, Meta, Pitch } from "@/shared/api";
import type { Opportunity } from "@/shared/opportunity";
import type { Query } from "@/shared/query";
import { interpretFixture, pitchFixture } from "./ask-fixture";

const USE_AI_FIXTURE = true;

export class ApiError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.error?.code ?? "internal");
  return data as T;
}

export async function getMeta(): Promise<Meta> {
  const res = await fetch("/api/meta");
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.error?.code ?? "internal");
  return data as Meta;
}

export async function getOpportunities(query: Query): Promise<Answer> {
  return post<Answer>("/api/opportunities", { query });
}

export async function interpret(
  text: string,
  language: Lang,
): Promise<{ query: Query; warnings: { code: string; params: { name: string } }[] }> {
  if (USE_AI_FIXTURE) {
    await wait(900);
    return interpretFixture(text);
  }
  return post("/api/ai/interpret", { text, language });
}

export async function getPitch(opportunity: Opportunity, query: Query, dataVersion: number, language: Lang): Promise<Pitch> {
  if (USE_AI_FIXTURE) {
    await wait(1400);
    return pitchFixture(opportunity, language);
  }
  const data = await post<{ pitch: Pitch }>("/api/ai/pitch", { opportunity, query, dataVersion, language });
  return data.pitch;
}
