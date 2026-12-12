import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { interpretAnswerSchema } from "../../shared/api";
import { readSeedFiles } from "../db/seedFiles";
import { interpret, interpretedSchema } from "./interpret";
import { AiError, createModelClient } from "./modelClient";

// Interpret without the network: the model is a list of answers. The real
// model is tried by hand, with the questions of ai.md and test-set.md.

const TODAY = "2026-12-13";
const data = readSeedFiles(join(process.cwd(), "data", "seed"));

type Sent = { system: string; user: string };
/** A model client whose model gives these answers, one per call. */
function modelSaying(...answers: (object | string)[]) {
  const sent: Sent[] = [];
  const queue = [...answers];
  const fetchFake = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    const { messages } = JSON.parse(String(init?.body)) as { messages: { content: string }[] };
    sent.push({ system: messages[0].content, user: messages[1].content });
    const answer = queue.shift() ?? {};
    const content = typeof answer === "string" ? answer : JSON.stringify(answer);
    return Response.json({ choices: [{ message: { role: "assistant", content } }] });
  }) as typeof fetch;
  const env = { MODEL_PROVIDER: "local", LOCAL_BASE_URL: "http://model.test/v1", LOCAL_MODEL: "accurate", LOCAL_FAST_MODEL: "fast" };
  const client = createModelClient({ env, fetch: fetchFake, log: () => {} });
  return { ask: (question: string) => interpret(question, data, TODAY, client.callModel), sent };
}

const STEP_1 = {
  anchorType: "project",
  anchorId: "prj_a_fost_o_gluma",
  periodStart: "2027-01-01",
  periodEnd: "2027-01-31",
  roles: ["guest"],
};

describe("Interpret: from the model's fields to a Query", () => {
  it("fills the defaults, also the two that depend on the Anchor", async () => {
    const model = modelSaying({ ...STEP_1, unknownNames: [] });
    const answer = await model.ask("Cine ar fi potrivit ca invitat în A fost o Glumă luna viitoare?");
    expect(interpretAnswerSchema.safeParse(answer).success).toBe(true);
    expect(answer.query).toMatchObject({ ...STEP_1, resultType: "people", goal: "similar_audience", limit: 10 });
    expect(Object.keys(answer.query)).toHaveLength(23);
    expect(answer.warnings).toEqual([]);
  });

  it("no field at all is a Query too: groups of two, no Anchor", async () => {
    const answer = await modelSaying({}).ask("Ce mai faci?");
    expect(answer.query).toMatchObject({ anchorType: null, resultType: "groups", groupSize: 2, goal: "balanced" });
  });

  it("each unknown name becomes one unknown_name warning", async () => {
    const model = modelSaying({ projectType: "music_video", unknownNames: ["Carla's Dreams", "Xyz", "Xyz"] });
    const answer = await model.ask("Cine s-ar potrivi cu Carla's Dreams și Xyz pentru un videoclip?");
    expect(answer.warnings).toEqual([
      { code: "unknown_name", params: { name: "Carla's Dreams" } },
      { code: "unknown_name", params: { name: "Xyz" } },
    ]);
    expect(answer.query).toMatchObject({ anchorType: null, projectType: "music_video" });
  });

  it("accepts an answer in a code fence after a <think> block", async () => {
    const wrapped = '<think>The show is in the list.</think>\n```json\n{"anchorType":"talent","anchorId":"tal_antonia"}\n```';
    expect((await modelSaying(wrapped).ask("Antonia?")).query.anchorId).toBe("tal_antonia");
  });
});

describe("Interpret: the call", () => {
  it("uses the accurate model, with the question alone in the user message", async () => {
    const model = modelSaying({});
    await model.ask("Who should Antonia work with?");
    expect(model.sent).toHaveLength(1);
    expect(model.sent[0].user).toBe("Who should Antonia work with?");
    expect(model.sent[0].system).toContain("tal_antonia | Antonia");
  });

  it("two questions get the same system message: the model server reads it once", async () => {
    const model = modelSaying({}, {});
    await model.ask("First question?");
    await model.ask("A second, different question?");
    expect(model.sent[1].system).toBe(model.sent[0].system);
  });
});

describe("Interpret: an answer that is not a valid Query goes back to the model once", () => {
  const retried = async (bad: object) => {
    const model = modelSaying(bad, { anchorType: "talent", anchorId: "tal_antonia" });
    const answer = await model.ask("Antonia?");
    expect(model.sent).toHaveLength(2);
    expect(answer.query.anchorId).toBe("tal_antonia");
    return model.sent[1].user;
  };

  it("an id that is not in Active Data, with the id named", async () => {
    expect(await retried({ anchorType: "talent", anchorId: "tal_carlas_dreams" })).toContain("anchorId: tal_carlas_dreams");
    expect(await retried({ skillIds: ["skl_juggling"] })).toContain("skillIds: skl_juggling");
    // An id of another kind is not an id of this kind.
    expect(await retried({ anchorType: "brand", anchorId: "prj_a_fost_o_gluma" })).toContain("rule 7");
  });

  it("a rule of query-spec.md, with its number", async () => {
    expect(await retried({ anchorType: "project" })).toContain("rule 1");
    expect(await retried({ ...STEP_1, resultType: "groups" })).toContain("rule 3");
    expect(await retried({ periodStart: "2027-01-01" })).toContain("rule 4");
  });

  it("a field that is not a Query field, or a value that is not allowed", async () => {
    expect(await retried({ anchor: "tal_antonia" })).toContain("anchor");
    expect(await retried({ roles: ["visitor"] })).toContain("roles");
    expect(await retried({ answer: ["tal_antonia", "tal_smiley"] })).toContain("answer");
  });

  it("a second bad answer is ai_invalid_output", async () => {
    const model = modelSaying({ anchorId: "tal_none" }, { anchorId: "tal_none" });
    const error = await model.ask("Who?").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AiError);
    expect((error as AiError).code).toBe("ai_invalid_output");
    expect(model.sent).toHaveLength(2);
  });
});

describe("Interpret: the schema alone", () => {
  const schema = interpretedSchema(data);

  it("keeps the model's fields and adds nothing but defaults", () => {
    const parsed = schema.parse({ groupSize: 3, differentDivisions: true, collaboration: "never_worked", projectType: "video_series" });
    expect(parsed.unknownNames).toEqual([]);
    expect(parsed.query).toMatchObject({ resultType: "groups", groupSize: 3, differentDivisions: true, goal: "balanced" });
  });

  it("refuses unknownNames that is not a list of names", () => {
    expect(schema.safeParse({ unknownNames: "Xyz" }).success).toBe(false);
    expect(schema.safeParse({ unknownNames: [""] }).success).toBe(false);
  });
});
