import { beforeEach, describe, expect, it } from "vitest";
import { pitchBodySchema } from "../../shared/api";
import { fakeModel } from "./fakeModel";
import { clearPitchCache, pitch } from "./pitch";
import { STEP_1, TODAY, cardOf, data } from "./pitchCards";

// ai.md, revising the idea: the idea on screen and the request go with the
// same facts; a Platform the request names is the one the idea names.

const store = { data, dataVersion: 1 };
const B = cardOf(STEP_1, 1);
const IDEA = {
  title: "Drăcea, invitat în A fost o Glumă",
  text: "Drăcea se potrivește ca invitat: are improvizația pe care o cere formatul. Ideea: un episod pe YouTube cu o provocare pentru gazde.",
};
const ON_TIKTOK = {
  title: "Provocarea de pe TikTok",
  text: "Drăcea ar putea duce provocarea gazdelor într-o serie scurtă. Fiecare clip pe TikTok ar începe cu o replică improvizată.",
};

beforeEach(() => clearPitchCache());

describe("Pitch: revising the idea", () => {
  it("sends the idea on screen and the request after the facts, and is never cached", async () => {
    const model = fakeModel(ON_TIKTOK, ON_TIKTOK);
    const body = { ...B, revise: { idea: IDEA, request: "pe TikTok" } };
    expect(pitchBodySchema.safeParse(body).success).toBe(true);
    expect(await pitch(body, store, TODAY, model.callModel)).toEqual({ pitch: ON_TIKTOK, cached: false });
    expect(model.sent[0].user).toContain(`# The idea the team sees now\nTitle: ${IDEA.title}`);
    expect(model.sent[0].user.endsWith("# What the team asks\npe TikTok")).toBe(true);
    expect((await pitch(body, store, TODAY, model.callModel)).cached).toBe(false);
    expect(model.sent).toHaveLength(2);
  });

  it("a Platform the request names must be the one of the idea", async () => {
    const model = fakeModel(IDEA, ON_TIKTOK);
    await pitch({ ...B, revise: { idea: IDEA, request: "pe TikTok" } }, store, TODAY, model.callModel);
    expect(model.sent).toHaveLength(2);
    expect(model.sent[1].user).toContain("name one of: TikTok");
  });

  it("a request is 1 to 200 characters", () => {
    expect(pitchBodySchema.safeParse({ ...B, revise: { idea: IDEA, request: " " } }).success).toBe(false);
    expect(pitchBodySchema.safeParse({ ...B, revise: { idea: IDEA, request: "x".repeat(201) } }).success).toBe(false);
  });
});
