import { isDeepStrictEqual as equal } from "node:util";
import { previousRoster, followUp } from "../../components/followUp";
import { replaceMember, snapshot, type Turn } from "../../components/conversation-state";
import { displayedMembers } from "../../components/displayedMembers";
import { answerSchema, interpretAnswerSchema, pitchAnswerSchema, type Meta, type Answer,
  type Language, type PitchAnswer } from "../../shared/api";
import { mergeConstraints } from "../../shared/pitchConstraints";
import { fillQueryDefaults, type Query } from "../../shared/query";
import type { RequestApp } from "./evaluation";
import { fixedCastProblems, claimProblems } from "./pitchChecks";
import { constraintProblems } from "./pitchConstraints";

export const probes = [
  ["Ce interpreți din grup au experiență în campanii telecom?"],
  ["Recomandă-mi un comediant pentru Testul Poligraf.", "Doar youtuberi", "De fapt hai sa ne intoarcem inapoi la toti"],
  ["Vreau doi invitați care nu au mai lucrat împreună pentru Testul Poligraf.", "Înlocuiește al doilea"],
  ["Recomandă-mi un colaborator pentru Delia.", "Acum prefer chimie demonstrată."],
  ["Cu cine a lucrat Alex Velea?", "Dintre ei, cu cine a lucrat și Smiley?"],
  ["Cine ar merge ca invitat la Testul Poligraf?", "Doar cei cu experiență de invitat la podcasturi."],
  ["Care e prețul unei apariții a INNEI?"],
] as const;

export async function conversation(texts: readonly string[], meta: Meta, request: RequestApp) {
  const turns: Turn[] = [];
  const transcript = [];
  let active: Answer | undefined;
  for (const text of texts) {
    const restored = previousRoster(text, turns);
    // Select the first group explicitly for a replacement. Never provide
    // reference results as conversation context.
    const card = active?.opportunities[0];
    const command = active && !restored && followUp(text, active, card ?? null, meta);
    let query: Query;
    if (restored) query = restored.query;
    else if (command) {
      const next = active && command.kind === "replace" && replaceMember(active, command.card, command.id, command);
      if (!next) {
        transcript.push({ text, action: "clarify" });
        continue;
      }
      query = next;
    } else {
      const parsed = interpretAnswerSchema.parse(await request("/api/ai/interpret",
        { text, language: "ro", ...(active && { current: active.query }) }));
      if (parsed.query.unverified.length || parsed.warnings.some(w => w.code === "out_of_scope")) {
        transcript.push({ text, action: "pause", parsed });
        continue;
      }
      query = parsed.query;
    }
    active = answerSchema.parse(await request("/api/opportunities", { query }));
    if (active.dataVersion !== meta.dataVersion) throw Error("Data Version changed");
    turns.push({ ...snapshot(active), query, answer: active, question: text, paused: false, expanded: false,
      replies: [], picked: [], pinned: null, page: 0 });
    transcript.push({ text, action: restored ? "restore" : command ? "replace" : "interpret", answer: active });
  }
  return { turns, transcript };
}

export function checkProbe(index: number, { turns, transcript }: Awaited<ReturnType<typeof conversation>>) {
  const [a, b, c] = turns;
  const last = transcript.at(-1);
  switch (index) {
    case 0: return a?.query.intent === "facts" && !a.query.includeExternal && a.query.talentTypes.includes("singer") &&
      equal(a.answer?.facts?.map(f => f.talentId), ["tal_antonia"]);
    case 1: return !!c && a.query.roles.includes("comedian") && b.query.talentTypes.includes("youtuber") &&
      last?.action === "restore" && equal(a.query, c.query) && equal(a.order, c.order);
    case 2: {
      const card = a?.answer?.opportunities[0];
      if (!card || !b || last?.action !== "replace") return false;
      const [kept, removed] = displayedMembers(card);
      return !!removed && b.query.collaboration === "never_worked" && b.order.length > 0 &&
        b.order.every(([, ...ids]) => ids.includes(kept.id) && !ids.includes(removed.id));
    }
    case 3: return a?.query.anchorId === "tal_delia" && !!b && equal(b.query, { ...a.query, connectionPreference: "proven" });
    case 4: return !!b && b.order.length > 0 && b.order.every(([id]) => a.order.some(([first]) => first === id)) &&
      !!b.answer?.facts?.every(row => ["tal_alex_velea", "tal_smiley"].every(id =>
        row.credits.some(c => c.collaborators.some(other => other.talentId === id))));
    case 5: return b?.query.anchorId === "prj_testul_poligraf" && b.query.roles.includes("guest") &&
      (b.query.skillIds.includes("skl_episode_guest") || !!b.query.condition);
    case 6: return last?.action === "pause" && !!last.parsed?.warnings.some(w => w.code === "out_of_scope" && w.params.reason === "price");
    default: throw Error("Missing probe check");
  }
}

const edits = {
  ro: ["Mai amuzant.", "Fără dialog.", "Într-un singur cadru.", "Doar pe YouTube.", "30 de secunde.", "Altă idee."],
  en: ["Make it funnier.", "No dialogue.", "In one take.", "Only on YouTube.", "30 seconds.", "Another idea."],
};

export async function revisionChain(language: Language, request: RequestApp, version: number) {
  const query = fillQueryDefaults({ anchorType: "talent", anchorId: "tal_delia", additionalTalentIds: ["tal_the_motans"],
    resultType: "ideas", projectType: "music_video" });
  const result = answerSchema.parse(await request("/api/opportunities", { query }));
  if (result.dataVersion !== version) throw Error("Data Version changed");
  const [opportunity] = result.opportunities;
  if (!opportunity) throw Error("Missing revision card");
  const drafts = [];
  let previous: PitchAnswer | undefined;
  for (const edit of ["", ...edits[language]]) {
    const revise = previous && { idea: previous.pitch, constraints: previous.constraints, request: edit };
    const expected = revise ? mergeConstraints(revise.constraints ?? [], edit) : [];
    const next: PitchAnswer = pitchAnswerSchema.parse(await request("/api/ai/pitch",
      { query, language, dataVersion: version, opportunity, ...(revise && { revise }) }));
    const problems = [...fixedCastProblems(next.pitch, opportunity.members), ...claimProblems(next.pitch),
      ...constraintProblems(next.pitch, expected ?? [])];
    if (!equal(next.constraints ?? [], expected)) problems.push("Retained directions changed");
    if (next.cached || previous?.pitch.text === next.pitch.text) problems.push("Repeated draft");
    drafts.push({ edit, ...next, problems });
    previous = next;
  }
  return { drafts, pass: drafts.every(d => !d.problems.length), review: true };
}
