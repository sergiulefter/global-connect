import { answerSchema, metaSchema, type Answer, type Meta } from "@/shared/api";
import snapshot from "@/app/landing-snapshot.json";

/*
  The landing page: one real search from the app, told by the scroll.
  The data is a snapshot of the API (meta, the answer to the demo question
  and its Pitch), so the page needs no database and no model.
*/
export const meta: Meta = metaSchema.parse(snapshot.meta);
export const answer: Answer = answerSchema.parse(snapshot.answer);
export const focus = answer.opportunities.find((o) => o.id === snapshot.focusId)!;
export const afterApproval: Answer = {
  ...answer,
  opportunities: answer.opportunities.filter((o) => !o.members.some((m) => m.id === snapshot.unavailableId)),
};

export const STEPS = ["ask", "interpret", "engine", "why", "pitch", "approve"] as const;
export const STAGES = ["hero", ...STEPS, "close"] as const;
export type Stage = (typeof STAGES)[number];
export const EASE = [0.22, 1, 0.36, 1] as const;

export const span = (local: number, a: number, b: number) => Math.max(0, Math.min(1, (local - a) / (b - a)));
