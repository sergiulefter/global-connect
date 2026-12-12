/*
  The browser side of the API (api.md). While the routes do not exist yet,
  USE_FIXTURE answers from ask-fixture.ts with the same shapes and a small
  delay, so loading states can be seen. Set it to false when the routes land.
*/
import type { Lang } from "@/i18n/messages";
import {
  FIXTURE_META,
  interpretFixture,
  pitchFixture,
  runFixture,
  type Answer,
  type Meta,
  type Opportunity,
  type Pitch,
  type Query,
} from "./ask-fixture";

const USE_FIXTURE = true;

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
  if (USE_FIXTURE) return FIXTURE_META;
  const res = await fetch("/api/meta");
  if (!res.ok) throw new ApiError("internal");
  return res.json();
}

export async function getOpportunities(query: Query): Promise<Answer> {
  if (USE_FIXTURE) {
    await wait(120);
    return runFixture(query);
  }
  return post<Answer>("/api/opportunities", { query });
}

export async function interpret(
  text: string,
  language: Lang,
): Promise<{ query: Query; warnings: { code: string; params: { name: string } }[] }> {
  if (USE_FIXTURE) {
    await wait(900);
    return interpretFixture(text);
  }
  return post("/api/ai/interpret", { text, language });
}

export async function getPitch(opportunity: Opportunity, query: Query, dataVersion: number, language: Lang): Promise<Pitch> {
  if (USE_FIXTURE) {
    await wait(1400);
    return pitchFixture(opportunity, language);
  }
  const data = await post<{ pitch: Pitch }>("/api/ai/pitch", { opportunity, query, dataVersion, language });
  return data.pitch;
}
