import { expect, it } from "vitest";
import { LANGS, MESSAGES } from "../i18n/messages";
import { answer, EXAMPLES, focus, meta, span, waveCount } from "./landing-story";
import { stageProgress } from "./useLandingStory";

it("backs the landing introduction with two shared Projects and seven NIBIRU listings", () => {
  expect(answer.opportunities[2]).toBe(focus);
  const path = focus.connectionPaths[0];
  expect(path).toMatchObject({
    fromId: "tal_iraffael", viaTalentId: "tal_theo_zeciu", toId: "tal_albert_nbn", distance: 2,
    projectIds: ["prj_theo_zeciu_casa_bantuita", "prj_buzz_house_2"],
  });
  const ids = [path.fromId, path.viaTalentId, path.toId];
  path.projectIds.forEach((id, i) => {
    expect(meta.projects.find((p) => p.id === id)?.talentIds).toEqual(expect.arrayContaining(ids.slice(i, i + 2)));
  });
  const shows = meta.projects.filter((p) => p.parentId === answer.anchor!.id);
  expect(shows.filter((p) => p.talentIds.includes(path.toId) && p.title.includes("2026"))).toHaveLength(7);
  expect(shows.some((p) => p.talentIds.includes(path.fromId))).toBe(false);
});

it.each(LANGS)("keeps %s landing copy within the brief's word limits", (lang) => {
  const copy = MESSAGES[lang];
  const words = (s: string) => s.trim().split(/\s+/).length;
  const limits = {
    headline: 8, sub: 25, "stat.path": 18, scroll: 4, "examples.title": 6,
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

it("keeps the typed Proposal, pending, press and approval cues in order", () => {
  const times = [0.2, 0.29, 0.3, 0.49, 0.5, 0.59, 0.6, 0.98];
  expect(times.map((time) => stageProgress("approve", time))).toEqual([0.2, 0.26, 0.3, 0.3, 0.5, 0.5, 1, 1]);
});

it("finishes each replay once its last animated value reaches the end", () => {
  for (const [stage, end] of [["ask", 0.97], ["why", 0.6], ["pitch", 1]] as const) {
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

it("keeps the story still before the first reason and Pitch fades", () => {
  expect(stageProgress("why", 0.19)).toBe(0);
  expect(stageProgress("why", 0.21)).toBe(0.21);
  expect(stageProgress("pitch", 0.39)).toBe(0);
  expect(stageProgress("pitch", 0.41)).toBe(0.41);
});
