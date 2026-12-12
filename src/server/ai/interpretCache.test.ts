import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readSeedFiles } from "../db/seedFiles";
import { fakeModel } from "./fakeModel";
import { interpretFromStore } from "./interpret";
import { InterpretCache } from "./interpretCache";
import { AiError } from "./modelClient";

const today = "2026-12-13";
const data = readSeedFiles(join(process.cwd(), "data", "seed"));
const store = { data, dataVersion: 1 };
const question = "Who should Antonia work with, apart from Xyz Unknown?";
const fields = { anchorType: "talent", anchorId: "tal_antonia", unknownNames: ["Xyz Unknown"] };

function setup(...answers: (object | string)[]) {
  const model = fakeModel(...answers);
  const cache = new InterpretCache(model.interpretModelIdentity);
  const ask = (text = question, snapshot = store, date = today) =>
    interpretFromStore(text, async () => snapshot, date, model.callModel, cache);
  return { ask, cache, model };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Interpret with fresh answers", () => {
  it.each([undefined, "false", "invalid"])("shares only calls in progress when the setting is %s", async (setting) => {
    vi.stubEnv("INTERPRET_RESPONSE_CACHE", setting);
    const { ask, model } = setup(fields, { ...fields, goal: "new_audience" });
    const [one, two] = await Promise.all([ask(), ask()]);
    expect(two).toEqual(one);
    expect(model.sent).toHaveLength(1);

    const repeat = await ask();
    expect(model.sent).toHaveLength(2);
    expect(model.sent[1]).toEqual(model.sent[0]);
    expect(repeat.query.goal).toBe("new_audience");
    expect(repeat).not.toEqual(one);
  });
});

describe("Interpret with response caching enabled", () => {
  beforeEach(() => {
    vi.stubEnv("INTERPRET_RESPONSE_CACHE", "true");
  });

  it("shares the call and validation retry, then reuses the complete Query and warnings", async () => {
    const { ask, model } = setup({ anchorId: "missing" }, fields);
    const [one, two] = await Promise.all([ask(), ask()]);
    expect(one.query.anchorId).toBe(fields.anchorId);
    expect(one.warnings).toEqual([{ code: "unknown_name", params: { name: "Xyz Unknown" } }]);
    one.query.roles.push("guest");
    one.warnings.length = 0;
    expect(two.query.roles).toEqual([]);
    expect(two.warnings).toHaveLength(1);
    expect(await ask()).toEqual(two);
    expect(model.sent).toHaveLength(2);
  });

  it("shares a failed call but lets a later request try again", async () => {
    const { ask, model } = setup("bad", "bad again", fields);
    const results = await Promise.allSettled([ask(), ask()]);
    for (const result of results) {
      expect(result).toMatchObject({ status: "rejected", reason: { code: "ai_invalid_output" } });
    }
    expect((await ask()).query.anchorId).toBe(fields.anchorId);
    expect(model.sent).toHaveLength(3);
  });

  it("never keeps a timeout", async () => {
    const { ask, cache, model } = setup(fields);
    const timeout = async (): Promise<never> => { throw new AiError("ai_timeout", "timeout"); };
    await expect(interpretFromStore(question, async () => store, today, timeout, cache))
      .rejects.toMatchObject({ code: "ai_timeout" });
    expect((await ask()).query.anchorId).toBe(fields.anchorId);
    expect(model.sent).toHaveLength(1);
  });

  it("separates questions, dates, approvals and changed lists after a reset to the same Data Version", async () => {
    const { ask, model } = setup();
    const changed = { ...data, projects: data.projects.slice(1) };
    await Promise.all([
      ask(), ask(question.toLowerCase()), ask(question, store, "2026-12-14"),
      ask(question, { ...store, dataVersion: 2 }), ask(question, { ...store, data: changed }),
    ]);
    expect(model.sent).toHaveLength(5);
  });

  it("each caller checks for an approval, even with an answer already in memory", async () => {
    const { ask, model, cache } = setup(fields, { unknownNames: ["Antonia", "Xyz Unknown"] });
    await ask();
    const changed = { ...data, talents: data.talents.filter((t) => t.id !== fields.anchorId) };
    const read = vi.fn().mockResolvedValueOnce(store).mockResolvedValue({ data: changed, dataVersion: 2 });
    const answer = await interpretFromStore(question, read, today, model.callModel, cache);
    expect(answer.query.anchorId).toBeNull();
    expect(model.sent).toHaveLength(2);
    expect(model.sent[1].system).not.toContain("tal_antonia |");
  });

  it("reuses only the 200 most recently used completed answers", async () => {
    const { ask, model } = setup();
    for (let n = 0; n < 200; n++) await ask(String(n));
    await ask("0");
    await ask("200");
    await ask("0");
    expect(model.sent).toHaveLength(201);
    await ask("1");
    expect(model.sent).toHaveLength(202);
  });
});
