import { expect, it } from "vitest";
import { span } from "./landing-story";
import { stageProgress } from "./useLandingStory";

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
