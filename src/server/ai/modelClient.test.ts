import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { aiStatusSchema } from "../../shared/aiStatus";
import { AiError, createModelClient, currentProvider, forRequest, type Job } from "./modelClient";
import { unlockHosted } from "./providerSession";
import { pitchOutputSchema } from "./pitch";

// No test here touches the network: `fetch` is replaced by a list of answers.

type Sent = {
  url: string;
  authorization: string | null;
  body: { model: string; temperature: number; messages: { role: string; content: string }[] };
};
/**
 * A string is the text of the model; a number is an HTTP status; "down" refuses; "silent" never answers.
 * An object is a raw answer: its status and its body, where "stalled" is a body that never arrives.
 */
type Reply = string | number | "down" | "silent" | { status: number; body: string | null | "stalled" };

function setup(env: Record<string, string>, replies: Reply[]) {
  const sent: Sent[] = [];
  const logs: string[] = [];
  const queue = [...replies];
  const fetchFake = (async (input: RequestInfo | URL, init?: RequestInit) => {
    sent.push({
      url: String(input),
      authorization: new Headers(init?.headers).get("Authorization"),
      body: JSON.parse(String(init?.body)),
    });
    const reply = queue.shift() ?? "{}";
    if (reply === "down") throw new TypeError("fetch failed");
    if (reply === "silent") {
      const signal = init?.signal as AbortSignal;
      return new Promise<Response>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
    }
    if (typeof reply === "number") return new Response("no", { status: reply });
    if (typeof reply === "object") {
      if (reply.body !== "stalled") return new Response(reply.body, { status: reply.status });
      const signal = init?.signal as AbortSignal;
      const never = new ReadableStream({ start: (c) => signal.addEventListener("abort", () => c.error(signal.reason)) });
      return new Response(never, { status: reply.status });
    }
    return Response.json({ choices: [{ message: { role: "assistant", content: reply } }] });
  }) as typeof fetch;
  return { ...createModelClient({ env, fetch: fetchFake, log: (line) => logs.push(line) }), sent, logs };
}

const LOCAL = {
  MODEL_PROVIDER: "local",
  LOCAL_BASE_URL: "http://accurate.test/v1",
  LOCAL_MODEL: "accurate-model",
  LOCAL_FAST_BASE_URL: "http://fast.test/v1/",
  LOCAL_FAST_MODEL: "fast-model",
  LOCAL_API_KEY: "secret-local-key",
};
// The local settings stay filled in: switching provider changes one variable.
const HOSTED = {
  ...LOCAL,
  MODEL_PROVIDER: "hosted",
  HOSTED_BASE_URL: "https://hosted.test/v1",
  HOSTED_MODEL: "hosted-model",
  HOSTED_API_KEY: "secret-hosted-key",
};

const schema = z.strictObject({ ok: z.boolean() });
const ask = (job: Job) => ({ job, system: "You are a test.", user: "Say ok.", schema });
const codeOf = async (promise: Promise<unknown>) =>
  promise.then(
    () => "no error",
    (error: unknown) => (error instanceof AiError ? error.code : `not an AiError: ${String(error)}`),
  );

describe("the model client: which server and model a job uses", () => {
  it("changes the Interpret cache identity only with settings used by Interpret", () => {
    const env = { ...LOCAL };
    const { interpretModelIdentity } = setup(env, []);
    const initial = interpretModelIdentity();
    expect(initial).not.toContain(env.LOCAL_API_KEY);
    env.LOCAL_FAST_MODEL = "another-fast-model";
    expect(interpretModelIdentity()).toBe(initial);
    env.LOCAL_MODEL = "another-model";
    expect(interpretModelIdentity()).not.toBe(initial);
    expect(setup(HOSTED, []).interpretModelIdentity()).not.toBe(initial);
  });

  it("Interpret uses the accurate model; Pitch and Extract use the fast one", async () => {
    const client = setup(LOCAL, ['{"ok":true}', '{"ok":true}', '{"ok":true}']);
    await client.callModel(ask("interpret"));
    await client.callModel(ask("pitch"));
    await client.callModel(ask("extract"));
    expect(client.sent.map((s) => [s.url, s.body.model])).toEqual([
      ["http://accurate.test/v1/chat/completions", "accurate-model"],
      ["http://fast.test/v1/chat/completions", "fast-model"],
      ["http://fast.test/v1/chat/completions", "fast-model"],
    ]);
  });

  it("an empty fast setting falls back to the setting of Interpret, each on its own", async () => {
    const client = setup({ ...LOCAL, LOCAL_FAST_BASE_URL: "", LOCAL_FAST_MODEL: "fast-model" }, ['{"ok":true}']);
    await client.callModel(ask("pitch"));
    expect([client.sent[0].url, client.sent[0].body.model]).toEqual([
      "http://accurate.test/v1/chat/completions",
      "fast-model",
    ]);
    const neither = setup({ MODEL_PROVIDER: "local", LOCAL_BASE_URL: LOCAL.LOCAL_BASE_URL, LOCAL_MODEL: "m" }, ['{"ok":true}']);
    await neither.callModel(ask("extract"));
    expect([neither.sent[0].url, neither.sent[0].body.model]).toEqual(["http://accurate.test/v1/chat/completions", "m"]);
  });

  it("the hosted provider uses one model for all three jobs", async () => {
    const client = setup(HOSTED, ['{"ok":true}', '{"ok":true}']);
    await client.callModel(ask("interpret"));
    await client.callModel(ask("pitch"));
    expect(client.sent.map((s) => [s.url, s.body.model, s.authorization])).toEqual([
      ["https://hosted.test/v1/chat/completions", "hosted-model", "Bearer secret-hosted-key"],
      ["https://hosted.test/v1/chat/completions", "hosted-model", "Bearer secret-hosted-key"],
    ]);
  });
});

describe("the model client: the request", () => {
  it("sends one system and one user message, and the temperature of the job", async () => {
    const client = setup(LOCAL, ['{"ok":true}', '{"ok":true}', '{"ok":true}']);
    for (const job of ["interpret", "extract", "pitch"] as const) await client.callModel(ask(job));
    expect(client.sent[0].body.messages).toEqual([
      { role: "system", content: "You are a test." },
      { role: "user", content: "Say ok." },
    ]);
    expect(client.sent.map((s) => s.body.temperature)).toEqual([0, 0, 0.7]);
  });

  it("sends the bearer key when one is set, and none when it is not", async () => {
    const withKey = setup(LOCAL, ['{"ok":true}']);
    await withKey.callModel(ask("interpret"));
    expect(withKey.sent[0].authorization).toBe("Bearer secret-local-key");
    const without = setup({ ...LOCAL, LOCAL_API_KEY: "" }, ['{"ok":true}']);
    await without.callModel(ask("interpret"));
    expect(without.sent[0].authorization).toBeNull();
  });
});

describe("the model client: the provider chosen in the interface", () => {
  it("a hosted model gets no temperature", async () => {
    const client = setup(HOSTED, ['{"ok":true}', '{"ok":true}']);
    for (const job of ["interpret", "pitch"] as const) await client.callModel(ask(job));
    expect(client.sent.map((s) => "temperature" in s.body)).toEqual([false, false]);
  });

  it("starts from MODEL_PROVIDER, then every job goes to the provider chosen", async () => {
    const client = setup(LOCAL, ['{"ok":true}', '{"ok":true}', '{"ok":true}', '{"ok":true}']);
    expect(client.currentProvider()).toBe("local");
    expect(client.chooseProvider("hosted")).toBe("hosted");
    expect(client.currentProvider()).toBe("hosted");
    // The hosted settings are missing from LOCAL: the choice must not invent them.
    expect(await codeOf(client.callModel(ask("pitch")))).toBe("ai_unreachable");
    const both = setup(HOSTED, ['{"ok":true}', '{"ok":true}', '{"ok":true}']);
    both.chooseProvider("local");
    for (const job of ["interpret", "pitch"] as const) await both.callModel(ask(job));
    expect(both.sent.map((s) => s.url)).toEqual(["http://accurate.test/v1/chat/completions", "http://fast.test/v1/chat/completions"]);
    both.chooseProvider("hosted");
    await both.callModel(ask("extract"));
    expect(both.sent[2].url).toBe("https://hosted.test/v1/chat/completions");
  });

  it("each client made in a test keeps its own choice", () => {
    const first = setup(LOCAL, []);
    first.chooseProvider("hosted");
    expect(setup(LOCAL, []).currentProvider()).toBe("local");
  });
});

describe("the model client: the provider chosen in a browser", () => {
  const requestWith = (cookie?: string) => new Request("http://app.test/", { headers: cookie ? { cookie } : {} });

  it("each request keeps its own choice, also while they overlap, and none outlives its request", async () => {
    vi.stubEnv("MODEL_PROVIDER", "hosted");
    vi.stubEnv("HOSTED_ACCESS_PASSWORD", "test access");
    try {
      const session = unlockHosted(requestWith(), "test access");
      if (session.error) throw new Error(session.error);
      const seen = await Promise.all([
        forRequest(requestWith(session.cookie.split(";")[0]), async () => {
          await new Promise((resolve) => setTimeout(resolve, 5));
          return currentProvider();
        }),
        forRequest(requestWith(), async () => currentProvider()),
      ]);
      expect(seen).toEqual(["hosted", "local"]);
      expect(currentProvider()).toBe("hosted");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("the model client: the answer", () => {
  it("records both failed Pitch attempts without logging the question, fields or output", async () => {
    const bad = { title: "Hidden".repeat(12), text: "Costă 1500 de euro. Pasul următor: altă idee." };
    const client = setup(LOCAL, ['{"hidden_key": "private text"}', JSON.stringify(bad)]);
    const request = { ...ask("pitch"), user: "private question", schema: pitchOutputSchema("YouTube", "ro", [], ["YouTube"]) };
    expect(await codeOf(client.callModel(request))).toBe("ai_invalid_output");
    expect(client.sent).toHaveLength(2);
    expect(client.logs).toHaveLength(1);
    const [log] = client.logs;
    expect(log).toContain("outcome=ai_invalid_output attempt1=");
    expect(log).toContain("unrecognized_keys");
    expect(log).toMatch(/attempt2=\S*title_too_big/);
    for (const rule of ["platform", "next_steps", "number", "money"]) expect(log).toContain(rule);
    expect(log).not.toMatch(/hidden|private|1500|euro|YouTube|Pasul|secret/i);
  });

  it("keeps the first rejection label after a successful Pitch retry", async () => {
    const good = { title: "Un duet", text: "Un duet pe YouTube. Publicul alege piesa." };
    const client = setup(LOCAL, ['{"title": bad}', JSON.stringify(good)]);
    expect(await client.callModel({ ...ask("pitch"), schema: pitchOutputSchema("YouTube", "ro") })).toEqual(good);
    expect(client.logs[0]).toMatch(/outcome=ok attempt1=invalid_json$/);
  });

  it("accepts an answer in a code fence or after a <think> block", async () => {
    const client = setup(LOCAL, ['```json\n{"ok": true}\n```', '<think>hm {"ok": false}</think>{"ok": true}']);
    expect(await client.callModel(ask("interpret"))).toEqual({ ok: true });
    expect(await client.callModel(ask("interpret"))).toEqual({ ok: true });
  });

  it("asks once more with the validation errors, and takes a good second answer", async () => {
    const client = setup(LOCAL, ['{"ok": "yes"}', '{"ok": true}']);
    expect(await client.callModel(ask("interpret"))).toEqual({ ok: true });
    expect(client.sent).toHaveLength(2);
    const [, second] = client.sent;
    expect(second.body.messages[0].content).toBe("You are a test.");
    expect(second.body.messages[1].content).toMatch(/^Say ok\.\n\n/);
    expect(second.body.messages[1].content).toContain("- ok: ");
  });

  it("a second failure is ai_invalid_output, after exactly two calls", async () => {
    const client = setup(LOCAL, ["not json", '{"ok": 1}', '{"ok": true}']);
    expect(await codeOf(client.callModel(ask("pitch")))).toBe("ai_invalid_output");
    expect(client.sent).toHaveLength(2);
  });

  it("still retries invalid model content inside a valid provider response", async () => {
    const client = setup(LOCAL, []);
    expect(await codeOf(client.callModel(ask("pitch")))).toBe("ai_invalid_output");
    expect(client.sent).toHaveLength(2);
  });

  it.each(["<html>Gateway</html>", "broken", '{"choices":[]}', '{"error":"unavailable"}'])(
    "never retries an unreadable provider response %s as a model correction", async body => {
      const client = setup(LOCAL, [{ status: 200, body }]);
      expect(await codeOf(client.callModel(ask("pitch")))).toBe("ai_unreachable");
      expect(client.sent).toHaveLength(1);
    });
});

describe("the model client: when the Model Provider does not answer", () => {
  it("a connection failure is ai_unreachable, with no second call", async () => {
    const client = setup(LOCAL, ["down"]);
    expect(await codeOf(client.callModel(ask("interpret")))).toBe("ai_unreachable");
    expect(client.sent).toHaveLength(1);
  });

  it("a status that is not 2xx is ai_unreachable", async () => {
    expect(await codeOf(setup(LOCAL, [500]).callModel(ask("interpret")))).toBe("ai_unreachable");
    expect(await codeOf(setup(LOCAL, [401]).callModel(ask("interpret")))).toBe("ai_unreachable");
  });

  it("a status that is not 2xx is ai_unreachable even when its body never arrives", async () => {
    const client = setup({ ...LOCAL, AI_TIMEOUT_MS: "30" }, [{ status: 502, body: "stalled" }]);
    expect(await codeOf(client.callModel(ask("interpret")))).toBe("ai_unreachable");
  });

  it("no answer within AI_TIMEOUT_MS is ai_timeout", async () => {
    const client = setup({ ...LOCAL, AI_TIMEOUT_MS: "30" }, ["silent"]);
    const started = performance.now();
    expect(await codeOf(client.callModel(ask("interpret")))).toBe("ai_timeout");
    expect(performance.now() - started).toBeLessThan(2000);
  });

  it("settings that cannot be used are ai_unreachable, and nothing is sent", async () => {
    const cases = [
      {},
      { ...LOCAL, MODEL_PROVIDER: "cloud" },
      { ...LOCAL, LOCAL_BASE_URL: "", LOCAL_FAST_BASE_URL: "" },
      { ...LOCAL, LOCAL_MODEL: "", LOCAL_FAST_MODEL: "" },
      { ...HOSTED, HOSTED_API_KEY: "" },
      { ...HOSTED, HOSTED_MODEL: "" },
      { ...LOCAL, AI_TIMEOUT_MS: "soon" },
    ];
    for (const env of cases) {
      const client = setup(env, ['{"ok":true}']);
      expect(await codeOf(client.callModel(ask("pitch")))).toBe("ai_unreachable");
      expect(client.sent).toHaveLength(0);
    }
  });
});

describe("the model client: the log", () => {
  it("logs provider, model, job, duration and outcome, and never a key or an address", async () => {
    const client = setup(LOCAL, ['{"ok":true}', "down", "nope", "nope"]);
    await client.callModel(ask("interpret"));
    await codeOf(client.callModel(ask("pitch")));
    await codeOf(client.callModel(ask("extract")));
    expect(client.logs).toHaveLength(3);
    expect(client.logs[0]).toMatch(/^\[ai\] job=interpret provider=local model=accurate-model durationMs=\d+ outcome=ok$/);
    expect(client.logs[1]).toMatch(/job=pitch provider=local model=fast-model durationMs=\d+ outcome=ai_unreachable$/);
    expect(client.logs[2]).toMatch(/job=extract .* outcome=ai_invalid_output$/);
    expect(client.logs.join("\n")).not.toMatch(/secret|\.test/);
  });

  it("an error message never carries a key", async () => {
    const client = setup({ ...HOSTED, HOSTED_MODEL: "" }, []);
    const message = await client.callModel(ask("pitch")).catch((error: Error) => error.message);
    expect(message).not.toMatch(/secret/);
  });
});

describe("modelStatus: GET /api/ai/status", () => {
  it("makes one minimal call to each model and reports both", async () => {
    const client = setup(LOCAL, ["ok", "ok"]);
    const status = aiStatusSchema.parse(await client.modelStatus());
    expect(status).toMatchObject({
      provider: "local",
      model: "accurate-model",
      reachable: true,
      fastModel: "fast-model",
      fastReachable: true,
    });
    expect(status.latencyMs).not.toBeNull();
    expect(status.fastLatencyMs).not.toBeNull();
    expect(client.sent.map((s) => s.body.model).sort()).toEqual(["accurate-model", "fast-model"]);
  });

  it("one call when both settings name the same server and model; the fast fields repeat it", async () => {
    const client = setup({ ...LOCAL, LOCAL_FAST_BASE_URL: "", LOCAL_FAST_MODEL: "" }, ["ok"]);
    const status = await client.modelStatus();
    expect(client.sent).toHaveLength(1);
    expect([status.fastModel, status.fastReachable, status.fastLatencyMs]).toEqual([
      status.model,
      status.reachable,
      status.latencyMs,
    ]);
    const hosted = setup(HOSTED, ["ok"]);
    expect(await hosted.modelStatus()).toMatchObject({ provider: "hosted", model: "hosted-model", fastModel: "hosted-model" });
    expect(hosted.sent).toHaveLength(1);
  });

  it("a model that does not answer is not reachable and has no latency; the other is still reported", async () => {
    // The two calls start together; the accurate model's is sent first.
    const client = setup(LOCAL, ["down", "ok"]);
    expect(aiStatusSchema.parse(await client.modelStatus())).toMatchObject({
      reachable: false,
      latencyMs: null,
      fastReachable: true,
    });
    const slow = setup({ ...LOCAL, AI_TIMEOUT_MS: "30" }, ["ok", "silent"]);
    expect(await slow.modelStatus()).toMatchObject({ reachable: true, fastReachable: false, fastLatencyMs: null });
    const broken = setup(LOCAL, [503, 404]);
    expect(await broken.modelStatus()).toMatchObject({ reachable: false, fastReachable: false });
  });

  it("an answer that is not a completion is not a model answering, whatever its status", async () => {
    const notModels: Reply[] = [
      { status: 200, body: "<html>Sign in to the network</html>" },
      { status: 200, body: '{"choices":[]}' },
      { status: 204, body: null },
      "",
      "  \n",
    ];
    for (const reply of notModels) {
      const client = setup(LOCAL, [reply, "ok"]);
      expect(await client.modelStatus()).toMatchObject({ reachable: false, latencyMs: null, fastReachable: true });
      expect(client.logs.find((line) => line.includes("model=accurate-model"))).toContain("outcome=ai_unreachable");
    }
  });

  it("one address written with and without a final slash is one server: one call", async () => {
    const env = { ...LOCAL, LOCAL_BASE_URL: "http://one.test/v1", LOCAL_FAST_BASE_URL: "http://one.test/v1/", LOCAL_FAST_MODEL: "" };
    const client = setup(env, ["ok"]);
    expect(await client.modelStatus()).toMatchObject({ reachable: true, fastReachable: true });
    expect(client.sent.map((s) => s.url)).toEqual(["http://one.test/v1/chat/completions"]);
  });

  it("settings without a model show as not reachable; an unknown provider is ai_unreachable", async () => {
    const client = setup({ MODEL_PROVIDER: "local" }, []);
    expect(aiStatusSchema.parse(await client.modelStatus())).toEqual({
      provider: "local",
      model: "",
      reachable: false,
      latencyMs: null,
      fastModel: "",
      fastReachable: false,
      fastLatencyMs: null,
    });
    expect(client.sent).toHaveLength(0);
    expect(await codeOf(setup({}, []).modelStatus())).toBe("ai_unreachable");
  });
});

describe("managed Local workers", () => {
  const managed = { ...LOCAL, LOCAL_MODEL_MANAGER: "true" };
  const preparing = { status: 202, body: '{"state":"preparing"}' };

  it("only waits for explicit preparation and polls without the question", async () => {
    vi.useFakeTimers();
    try {
      const client = setup(managed, [preparing, preparing, { status: 200, body: '{"state":"ready"}' }, '{"ok":true}']);
      const input = ask("interpret");
      const answer = client.callModel(input);
      await vi.advanceTimersByTimeAsync(5100);
      expect(await answer).toEqual({ ok: true });
      expect(client.sent.map(s => s.url.split("/").pop())).toEqual(["completions", "prepare", "prepare", "completions"]);
      expect(client.sent[1].body).toEqual({ model: managed.LOCAL_MODEL, system: input.system });
      expect(client.sent[0].body).toEqual(client.sent[3].body);
    } finally { vi.useRealTimers(); }
  });

  it("does not submit an ambiguous generation twice", async () => {
    const client = setup(managed, [{ status: 202, body: '{"state":"unknown"}' }]);
    expect(await codeOf(client.callModel(ask("pitch")))).toBe("ai_unreachable");
    expect(client.sent).toHaveLength(1);
  });

  it("never prepares hosted models", async () => {
    const client = setup({ ...HOSTED, LOCAL_MODEL_MANAGER: "true" }, []);
    expect(await client.prepareModel("pitch", "hello")).toBe("disabled");
    expect(client.sent).toHaveLength(0);
  });
});
