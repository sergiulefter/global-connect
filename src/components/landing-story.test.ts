import { landingMeta } from "../server/db/landingMeta";
import { expect, it } from "vitest";
import { LANGS, MESSAGES } from "../i18n/messages";
import { pitchOutputSchema } from "../server/ai/pitch";
import {
  afterApproval, answer, DIVE_EXAMPLES, EXAMPLE_CREDITS, EXAMPLES, focus, landingView,
  meta, percentWithoutSharedProject, span, unpairedPercent, waveCount,
} from "./landing-story";
import { canScrollChapter, stageProgress } from "./useLandingStory";

it("counts each internal pair once across Projects, regardless of billing order", () => {
  const talents = meta.talents.filter((t) => !t.isExternal).slice(0, 3);
  const external = meta.talents.find((t) => t.isExternal)!;
  const talentIds = [talents[0].id, external.id, talents[1].id];
  const projects = [
    { ...meta.projects[0], talentIds },
    { ...meta.projects[1], talentIds: [...talentIds].reverse() },
  ];
  expect(percentWithoutSharedProject({ talents: [...talents, external], projects })).toBe(67);
  expect(percentWithoutSharedProject({ talents: [talents[0]], projects })).toBe(0);
  expect(unpairedPercent).toBe(83);
});

it("shows three real credits for the artist named on the Examples screen", () => {
  const [id] = DIVE_EXAMPLES.towards;
  const artist = meta.talents.find((t) => t.id === id)!;
  for (const lang of LANGS) expect(MESSAGES[lang]["landing.examples.projects.question"]).toContain(artist.name);
  expect(new Set(EXAMPLE_CREDITS.map(([project]) => project)).size).toBe(3);
  for (const [project, talent] of EXAMPLE_CREDITS) {
    expect(talent).toBe(id);
    expect(meta.projects.find((p) => p.id === project && !p.brandId)?.talentIds).toContain(id);
  }
});

it("connects the top result to NIBIRU through Andra and Smiley’s duet", () => {
  expect(answer.opportunities[0]).toBe(focus);
  const path = focus.connectionPaths[0];
  expect(path).toEqual({
    fromId: "tal_andra", viaTalentId: null, toId: "tal_smiley", distance: 1,
    projectIds: ["prj_andra_smiley_doar_vina_ta"],
  });
  const duet = meta.projects.find((p) => p.id === path.projectIds[0]);
  expect(duet?.talentIds).toEqual(expect.arrayContaining([path.fromId, path.toId]));
  const shows = meta.projects.filter((p) => p.parentId === answer.anchor!.id);
  expect(shows.filter((p) => p.talentIds.includes(path.toId) && p.title.includes("2026"))).toHaveLength(9);
});

it.each(LANGS)("accepts the %s landing example under the app's Pitch rules", (lang) => {
  const copy = MESSAGES[lang];
  const schema = pitchOutputSchema("Andra, Smiley, NIBIRU, Live, YouTube", lang, [], ["Live", "YouTube"]);
  schema.parse({ title: copy["landing.pitch.name"], text: copy["landing.pitch.text"] });
});

it.each(LANGS)("keeps %s landing copy within the brief's word limits", (lang) => {
  const copy = MESSAGES[lang];
  const words = (s: string) => s.trim().split(/\s+/).length;
  const limits = {
    headline: 8, sub: 25, "stat.pairs": 18, scroll: 4, "examples.title": 6,
    "examples.sub": 15, "examples.close": 10, "ask.title": 7, "ask.body": 30,
  } as const;
  for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
    expect(words(copy[`landing.${key}`]), key).toBeLessThanOrEqual(limits[key]);
  }
  for (const key of EXAMPLES) {
    expect(words(copy[`landing.examples.${key}.type`])).toBeLessThanOrEqual(2);
    expect(words(copy[`landing.examples.${key}.line`])).toBeLessThanOrEqual(8);
  }
});

it("updates the Engine list once per row without changing its reveal times", () => {
  const values = new Set<number>();
  for (let frame = 0; frame <= 240; frame++) {
    const time = frame / 240;
    const local = stageProgress("engine", time);
    values.add(local);
    expect(Math.ceil(span(local, 0, 0.5) * 5)).toBe(Math.min(5, Math.ceil(time * 10)));
  }
  expect(values.size).toBe(6);
});

it("returns to the turning catalogue after approval and restores the updated ranking on the way back", () => {
  expect(landingView("approve", 0).ranking).toBe(answer);
  const updated = landingView("approve", 1);
  expect(updated.ranking).toBe(afterApproval);
  expect(updated.active).toBe(afterApproval.opportunities[0]);
  expect(updated.turning).toBe(false);
  const closing = landingView("close", 0);
  expect(closing).toEqual(landingView("hero", 1));
  expect(closing).toMatchObject({ turning: true, ranking: null, active: undefined, dive: null });
  expect(landingView("close", 1)).toEqual(closing);
});

it("keeps the typed Proposal, pending, press and approval cues in order", () => {
  const times = [0.2, 0.29, 0.3, 0.49, 0.5, 0.59, 0.6, 0.98];
  expect(times.map((time) => stageProgress("approve", time))).toEqual([0.2, 0.26, 0.3, 0.3, 0.5, 0.5, 1, 1]);
});

it("finishes each replay once its last animated value reaches the end", () => {
  for (const [stage, end] of [["ask", 0.97], ["why", 0.6], ["pitch", 0.4]] as const) {
    expect(stageProgress(stage, end - 0.01)).toBeLessThan(1);
    expect(stageProgress(stage, end)).toBe(1);
  }
});

it("updates the question between typing and chips only when a new link lights up", () => {
  let last = 0;
  let updates = 0;
  for (let frame = 0; frame <= 648; frame++) {
    const time = frame / 648;
    const next = stageProgress("ask", time, last);
    expect(waveCount(next)).toBe(waveCount(time));
    expect(span(next, 0.02, 0.32)).toBe(span(time, 0.02, 0.32));
    expect(span(next, 0.84, 0.97)).toBe(span(time, 0.84, 0.97));
    if (next !== last && last >= 0.32 && time < 0.84) updates++;
    last = next;
  }
  expect(updates).toBeLessThanOrEqual(waveCount(1));
});

it("keeps the story still before the first reason appears", () => {
  expect(stageProgress("why", 0.19)).toBe(0);
  expect(stageProgress("why", 0.21)).toBe(0.21);
});

it("replaces Pitch loading with the complete draft in a single update", () => {
  expect([0, 0.39, 0.4, 0.7, 1].map(time => stageProgress("pitch", time))).toEqual([0, 0, 1, 1, 1]);
});

it("refreshes the public catalogue while keeping the exclusions of the landing story", () => {
  const hidden = new Set(["tal_theo_zeciu", "tal_albert_nbn", "tal_iraffael"]);
  const visible = new Set(meta.talents.map(t => t.id));
  const ids = new Set(meta.projects.map(p => p.id));
  expect(visible.size).toBe(115);
  expect([...visible].some(id => hidden.has(id))).toBe(false);
  expect(meta).toEqual(landingMeta());
  expect(meta.brands).toEqual([]);
  expect(ids.size).toBe(meta.projects.length);
  expect(meta.projects.every(p => (!p.parentId || ids.has(p.parentId)) &&
    p.talentIds.every(id => visible.has(id)))).toBe(true);
  expect(meta.projects.find(p => p.id === "prj_fs_292")?.talentIds)
    .toEqual(["tal_alex_velea","tal_connect_r","tal_mihai_morar","tal_smiley"]);
  expect(ids.has("prj_pol_albert_badd")).toBe(false);
});

it.each(LANGS)("keeps %s landing data note free of fictional brands, budgets, demo values and scores", (lang) => {
  const note = MESSAGES[lang]["landing.close.data"];
  expect(note).not.toMatch(/fictiv|fictional|buget|budget|demonstrat|scor|score/i);
  expect(note).toMatch(/public/i);
});

it("keeps the dates in the presentation aligned with the example Query", () => {
  const year = answer.query.periodStart!.slice(0, 4);
  expect(answer.query.periodEnd?.startsWith(year)).toBe(true);
  for (const lang of LANGS) {
    for (const key of ["landing.ask.question", "landing.approve.typed", "landing.approve.unavailable"] as const) {
      expect(MESSAGES[lang][key]).toContain(year);
    }
  }
});

it("allows a chapter to scroll before switching sections at either edge", () => {
  const box = { clientHeight: 420, scrollHeight: 620, scrollTop: 0 };
  expect(canScrollChapter(box, 1)).toBe(true);
  expect(canScrollChapter(box, -1)).toBe(false);
  box.scrollTop = 90;
  expect(canScrollChapter(box, 1)).toBe(true);
  expect(canScrollChapter(box, -1)).toBe(true);
  box.scrollTop = 199.75;
  expect(canScrollChapter(box, 1)).toBe(false);
  expect(canScrollChapter(box, -1)).toBe(true);
  expect(canScrollChapter({ ...box, scrollTop: 0, scrollHeight: 420 }, 1)).toBe(false);
});
