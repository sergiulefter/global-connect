import { expect, it } from "vitest";
import { pitchAnswerSchema, pitchBodySchema } from "../../shared/api";
import { mergeConstraints, type PitchConstraint } from "../../shared/pitchConstraints";
import { fakeModel } from "./fakeModel";
import { pitch } from "./pitch";
import { STEP_1, TODAY, cardOf, data } from "./pitchCards";
import { constraintProblems } from "./pitchConstraints";

const card = cardOf(STEP_1, 1);
const store = { data, dataVersion: 1 };
const idea = { title: "Test", text: "The challenge runs on YouTube. The hosts take turns." };
const short = { title: "Challenge", text: "Drăcea filmează un clip de 30 de secunde pe TikTok. Gazdele îi răspund." };
const single = { ...short, text: short.text.replace("un clip", "într-un singur cadru un clip") };
const final = { ...single, text: single.text.replace("răspund", "răspund cu o improvizație") };
const request = "30 de secunde pe TikTok, fără voce din off";
const retained = mergeConstraints([], request)!;

it("round-trips constraints between three uncached revisions without leaking them into the first version", async () => {
  const model = fakeModel(short, single, final, { ...idea, text: idea.text.replace("take turns", "race against each other") });
  const revise = async (idea: typeof short, request: string, constraints?: PitchConstraint[]) => {
    const body = pitchBodySchema.parse({ ...card, revise: { idea, request, constraints } });
    return pitchAnswerSchema.parse(await pitch(body, store, TODAY, model.callModel));
  };
  const a = await revise(idea, request);
  const b = await revise(a.pitch, "Dintr-un singur cadru", a.constraints);
  const c = await revise(b.pitch, "Adaugă improvizație", b.constraints);
  expect(a.constraints).toEqual(retained);
  expect(b.constraints).toHaveLength(4);
  expect(c.constraints).toHaveLength(5);
  expect(c.cached).toBe(false);
  expect(model.sent[2].user).toContain("exactly 30 seconds");
  expect(model.sent[2].user).toContain("Omit voiceover");
  expect(model.sent[2].user).toContain("one take");
  expect(model.sent[2].user).toContain("Platforms the idea may name: TikTok");
  expect((await revise(idea, "Bolder", [])).constraints).toEqual([]);
  expect(model.sent[3].user).not.toContain("Omit voiceover");
});

it("stops a conflict before a model call and rejects stale or malformed constraints", async () => {
  const model = fakeModel();
  const body = { ...card, revise: { idea, request: "On TikTok, no TikTok", constraints: retained } };
  await expect(pitch(body, store, TODAY, model.callModel)).rejects.toMatchObject({ code: "invalid_request" });
  expect(model.sent).toHaveLength(0);
  expect(pitchBodySchema.safeParse({ ...body, revise: { ...body.revise, constraints: [...retained, ...retained] } }).success).toBe(false);
});

it.each([
  { ...short, title: "TikTok voiceover" },
  { ...short, text: short.text.replace("30", "60") },
  { ...short, text: short.text.replace("TikTok", "YouTube") },
])("retries a draft that loses an inherited direction", async (bad) => {
  const model = fakeModel(bad, short);
  const body = { ...card, revise: { idea, request: "Mai îndrăzneț", constraints: retained } };
  const result = await pitch(body, store, TODAY, model.callModel);
  expect(result.pitch).toEqual(short);
  expect(model.sent).toHaveLength(2);
});

it("fails cleanly after a second bad draft and never changes earlier requirements", async () => {
  const model = fakeModel(short, short);
  const body = { ...card, revise: { idea: short, request: "One take", constraints: retained } };
  await expect(pitch(body, store, TODAY, model.callModel)).rejects.toMatchObject({ code: "ai_invalid_output" });
  expect(body.revise.constraints).toEqual(mergeConstraints([], request));
  expect(model.sent[1].user).toContain("one take");
});

it("passes pinned team notes as directions, and never derives constraints from the generated text", async () => {
  const note = { kind: "note", text: "Use a red scarf." } as const;
  const model = fakeModel(short);
  const body = { ...card, revise: { idea, request: "Pe TikTok", constraints: [note] } };
  const result = await pitch(body, store, TODAY, model.callModel);
  expect(model.sent[0].user).toContain(note.text);
  expect(result.constraints).toEqual([note, { kind: "platform", name: "TikTok", exclude: false }]);
});

it("checks explicit absences without treating negated language as a violation", () => {
  const rules = mergeConstraints([], "No audience or voting. Without singing.")!;
  const errors = (text: string) => constraintProblems({ title: "Demo", text }, rules);
  expect(errors("Without singing. Fără public sau vot.")).toEqual([]);
  expect(errors("The audience votes. Delia sings.")).toHaveLength(3);
  expect(errors("Delia cântă. Publicul votează.")).toHaveLength(3);
});

it("compares duration in equivalent units and verifies minimum and maximum lengths", () => {
  const check = (request: string, text: string) => constraintProblems({ title: "Demo", text }, mergeConstraints([], request)!);
  expect(check("60 seconds", "Un minut.")).toEqual([]);
  expect(check("At most 30 seconds", "15 secunde.")).toEqual([]);
  expect(check("At most 30 seconds", "1 minute.")).toHaveLength(1);
  expect(check("At least 1 minute", "45 seconds.")).toHaveLength(1);
  expect(check("30 seconds", "A short clip.")).toHaveLength(1);
});
