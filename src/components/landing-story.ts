import { answerSchema, metaSchema, type Answer, type Meta } from "@/shared/api";
import snapshot from "@/app/landing-snapshot.json";
import type { Catalogue } from "./globe-map";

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

export const STEPS = ["ask", "engine", "why", "pitch", "approve"] as const;
export const STAGES = ["hero", ...STEPS, "close"] as const;
export type Stage = (typeof STAGES)[number];
export const EASE = [0.22, 1, 0.36, 1] as const;

export const span = (local: number, a: number, b: number) => Math.max(0, Math.min(1, (local - a) / (b - a)));

/*
  What the model reads, as real Project → Talent links of the Globe.
  The question: the Anchor, NIBIRU, and the people of its shows, lit in a
  wave that spreads out from NIBIRU. The Pitch: the Connection Path of the
  card, the one "Drumul" shows, kept lit while the camera goes in.
*/
export const anchorId = answer.anchor!.id;
const READ_QUESTION: [string, string][] = meta.projects
  .filter((p) => p.id === anchorId || p.parentId === anchorId)
  .flatMap((p) => p.talentIds.map((id): [string, string] => [p.id, id]));
const READ_CARD: [string, string][] = (() => {
  const path = focus.connectionPaths[0];
  const ids = [path.fromId, ...(path.viaTalentId ? [path.viaTalentId] : []), path.toId];
  return path.projectIds.flatMap((project, i): [string, string][] => [[project, ids[i]], [project, ids[i + 1]]]);
})();

/** Where the camera goes: towards NIBIRU for the question, towards the people of the path for the Pitch. */
export const DIVE_QUESTION = { depth: 2.4, towards: [anchorId] };
export const DIVE_CARD = { depth: 2, towards: [...new Set(READ_CARD.map(([, talent]) => talent))] };

/** How many of the question's links light up: the ones around NIBIRU, in view once the camera is inside. */
const WAVE = 48;

/** The question's links, nearest to the Anchor on the Globe first. */
export function waveFrom(map: Catalogue): [string, string][] {
  const at = new Map(map.markers.map((m) => [m.id, m]));
  const origin = at.get(anchorId)!;
  const distance = ([project]: [string, string]) => {
    const m = at.get(project)!;
    return Math.hypot(m.x - origin.x, m.y - origin.y, m.z - origin.z);
  };
  return [...READ_QUESTION].sort((a, b) => distance(a) - distance(b)).slice(0, WAVE);
}

/**
 * The links lit at a moment of a stage where the model works. An empty list
 * still counts: from the first frame inside, the other links stay quiet.
 */
export function glowAt(stage: Stage, local: number, wave: [string, string][]): [string, string][] {
  if (stage === "pitch") return READ_CARD;
  return wave.slice(0, Math.ceil(span(local, 0.3, 0.95) * wave.length));
}

/*
  The size of the gap, computed from the data on this page: of all pairs of
  the group's own Talents, how many share no Project, and how many of those
  already have someone in common (a Talent who shares a Project with each:
  distance 2, as the Engine counts it).
*/
export const GAP = (() => {
  const circle = new Map<string, Set<string>>();
  for (const p of meta.projects) {
    for (const a of p.talentIds) for (const b of p.talentIds) if (a !== b) circle.set(a, (circle.get(a) ?? new Set<string>()).add(b));
  }
  const own = meta.talents.filter((x) => !x.isExternal).map((x) => x.id);
  let pairs = 0, apart = 0, bridged = 0;
  own.forEach((a, i) => own.slice(i + 1).forEach((b) => {
    pairs++;
    const ofA = circle.get(a) ?? new Set<string>(), ofB = circle.get(b) ?? new Set<string>();
    if (ofA.has(b)) return;
    apart++;
    if ([...ofA].some((id) => ofB.has(id))) bridged++;
  }));
  return { apartShare: Math.round((apart / pairs) * 100), bridged };
})();
