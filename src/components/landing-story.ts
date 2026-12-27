import { answerSchema, metaSchema, type Answer, type Meta } from "@/shared/api";
import snapshot from "@/app/landing-snapshot.json";
import type { Catalogue } from "./globe-map";

/*
  The landing story combines public credits with illustrative scores.
  The question and Pitch live in the two message files.
*/
export const meta: Meta = metaSchema.parse(snapshot.meta);

/** Repeated credits for the same pair count once, including shared lineups. */
export function percentWithoutSharedProject(data: Pick<Meta, "talents" | "projects">) {
  const internal = new Set(data.talents.filter((t) => !t.isExternal).map((t) => t.id));
  const total = internal.size * (internal.size - 1) / 2;
  if (!total) return 0;
  const shared = new Set<string>();
  for (const project of data.projects) {
    const ids = project.talentIds.filter((id) => internal.has(id)).sort();
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) shared.add(`${ids[i]}+${ids[j]}`);
    }
  }
  return Math.round(100 * (total - shared.size) / total);
}

export const unpairedPercent = percentWithoutSharedProject(meta);
export const answer: Answer = answerSchema.parse(snapshot.answer);
export const focus = answer.opportunities.find((o) => o.id === snapshot.focusId)!;
export const afterApproval: Answer = {
  ...answer,
  opportunities: answer.opportunities.filter((o) => !o.members.some((m) => m.id === snapshot.unavailableId)),
};

export const EXAMPLES = ["facts", "projects", "groups"] as const;
export const STEPS = ["ask", "engine", "why", "pitch", "approve"] as const;
export const STAGES = ["hero", "examples", ...STEPS, "close"] as const;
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
export const READ_CARD: [string, string][] = (() => {
  const path = focus.connectionPaths[0];
  const ids = [path.fromId, ...(path.viaTalentId ? [path.viaTalentId] : []), path.toId];
  return path.projectIds.flatMap((project, i): [string, string][] => [[project, ids[i]], [project, ids[i + 1]]]);
})();

// Show a recording, podcast and NIBIRU programme credited to the artist
// in the second example. Only highlight links present in the snapshot.
export const DIVE_EXAMPLES = { depth: 1.55, towards: ["tal_alex_velea"] };
const exampleProjects = ["prj_combinatia", "prj_fain_si_simplu", "prj_nibiru_center_2026_08_30"];
export const EXAMPLE_CREDITS: [string, string][] = meta.projects
  .filter((p) => exampleProjects.includes(p.id) && p.talentIds.includes(DIVE_EXAMPLES.towards[0]))
  .map((p) => [p.id, DIVE_EXAMPLES.towards[0]]);

/** Where the camera goes: towards NIBIRU for the question, towards the people of the path for the Pitch. */
export const DIVE_QUESTION = { depth: 2.4, towards: [anchorId] };
export const DIVE_CARD = { depth: 2, towards: [...new Set(READ_CARD.map(([, talent]) => talent))] };

/** The opening and closing views share the same freely turning catalogue. */
export function landingView(stage: Stage, local: number) {
  const approved = stage === "approve" && local >= 0.6;
  const shown = approved ? afterApproval : answer;
  const ranked = stage === "engine" || stage === "why" || stage === "approve";
  const active = stage === "why" || stage === "pitch" ? focus : ranked ? shown.opportunities[0] : undefined;
  return {
    approved, active, ranking: ranked ? shown : null,
    turning: stage === "hero" || stage === "close",
    detail: stage === "why" || stage === "examples",
    dive: stage === "examples" ? DIVE_EXAMPLES : stage === "ask" ? DIVE_QUESTION : stage === "pitch" ? DIVE_CARD : null,
  };
}

/** How many of the question's links light up: the ones around NIBIRU, in view once the camera is inside. */
const WAVE = Math.min(48, READ_QUESTION.length);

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

/** Between typing and the filter chips, only a new link changes the scene. */
export function waveCount(local: number) {
  return Math.ceil(span(local, 0.3, 0.95) * WAVE);
}
