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

describe("Pitch: keeping the selected Project Idea format", () => {
  it("does not turn editorial audience segments into a measured following", async () => {
    const body = cardOf({ anchorType: "talent", anchorId: "tal_delia", resultType: "ideas", projectType: "live_show" }, 0, "en");
    const final = { title: "Paper trail", text: "Delia opens the concert on YouTube with a note on a scrap of paper. Holy Molly answers it from the other end of the stage." };
    const model = fakeModel({ ...final, text: final.text + " It unites Delia’s audience with Holy Molly’s international festival following." }, final);
    expect((await pitch(body, store, TODAY, model.callModel)).pitch).toEqual(final);
    expect(model.sent[1].user).toContain("audience labels");
  });

  it.each([
    ["live_show", "În fiecare episod ei scriu un refren pe YouTube.", "single live stage performance"],
    ["song", "Formatul video va folosi tranziții pe YouTube.", "song itself"],
  ] as const)("retries a draft that changes the %s brief, including on revision", async (projectType, wrong, hint) => {
    const body = cardOf({ anchorType: "talent", anchorId: "tal_the_motans", resultType: "ideas", projectType });
    const final = {
      title: "Ultimul apel",
      text: projectType === "song"
        ? "The Motans cântă despre un apel pierdut. DOMINO face din tonul de apel ritmul refrenului piesei de pe YouTube."
        : "The Motans deschide concertul cu o strofă lentă. Connect-R reia refrenul la final, pe YouTube.",
    };
    const previous = { title: "Ecoul", text: "The Motans începe cu un refren în șoaptă pe YouTube. O a doua voce îi răspunde." };
    for (const revise of [undefined, { idea: previous, request: "O altă idee" }]) {
      const model = fakeModel({ title: "Altă idee", text: wrong + " Refrenul revine la final." }, final);
      const answer = await pitch({ ...body, revise }, store, TODAY, model.callModel);
      expect(answer.pitch).toEqual(final);
      expect(model.sent[1].user).toContain(hint);
    }
  });
});

describe("Pitch: revising the idea", () => {
  it("sends the idea on screen and the request after the facts, and is never cached", async () => {
    const model = fakeModel(ON_TIKTOK, ON_TIKTOK);
    const body = { ...B, revise: { idea: IDEA, request: "pe TikTok" } };
    expect(pitchBodySchema.safeParse(body).success).toBe(true);
    expect(await pitch(body, store, TODAY, model.callModel)).toEqual({ pitch: ON_TIKTOK, cached: false, constraints: [{ kind: "platform", name: "TikTok", exclude: false }] });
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

it.each(["Fără TikTok.", "No TikTok.", "Don’t mention TikTok.", "Fara TikTok-ul si Instagram.", "Nu pe TikTok, doar pe YouTube.",
  "On YouTube instead of TikTok.", "YouTube only.", "Without TikTok or Instagram."])(
  "excludes forbidden services in the title and text even if the previous version named them: %s", async (request) => {
    const bad = { title: ON_TIKTOK.title, text: IDEA.text };
    const model = fakeModel(bad, IDEA);
    const body = { ...B, revise: { idea: ON_TIKTOK, request } };
    expect((await pitch(body, store, TODAY, model.callModel)).pitch).toEqual(IDEA);
    expect(model.sent[1].user).toContain("omit TikTok");
    expect(model.sent[0].user).toMatch(/Platforms the idea may name: YouTube/);
  },
);

it("forbids an excluded service in the text alongside an explicitly allowed one", async () => {
  const bad = { ...IDEA, text: IDEA.text.replace("YouTube", "YouTube și Instagram") };
  const model = fakeModel(bad, IDEA);
  await pitch({ ...B, revise: { idea: ON_TIKTOK, request: "Fără TikTok și Instagram." } }, store, TODAY, model.callModel);
  expect(model.sent[1].user).toContain("omit Instagram");
});

it("allows a platform-free revision when every allowed service is excluded", async () => {
  const idea = { ...IDEA, text: IDEA.text.replace(" pe YouTube", "") };
  const model = fakeModel(IDEA, idea);
  const body = { ...B, revise: { idea: IDEA, request: "Fără YouTube, Instagram sau Live." } };
  expect((await pitch(body, store, TODAY, model.callModel)).pitch).toEqual(idea);
  expect(model.sent[0].user).toContain("Platforms the idea may name: none");
});
