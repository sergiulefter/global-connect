import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import { z } from "zod";
import type { AiStatus } from "../../shared/aiStatus";
import type { AiErrorCode } from "../../shared/errors";
import { readAnswer } from "./modelOutput";
import { providerSession } from "./providerSession";

// The model client of docs/01-architecture/ai.md: the only file that knows
// where the Model Provider is. Every model call of the app goes through
// `callModel`; `modelStatus` is the check behind `GET /api/ai/status`.

export type Job = "interpret" | "extract" | "pitch";

/** Interpret and Extract must copy ids and dates exactly; a Pitch may vary its wording. */
const TEMPERATURE: Record<Job, number> = { interpret: 0, extract: 0, pitch: 0.7 };

export class AiError extends Error {
  readonly code: AiErrorCode;
  constructor(code: AiErrorCode, message: string) {
    super(message);
    this.name = "AiError";
    this.code = code;
  }
}

const setting = z.string().optional();
const settingsSchema = z.object({
  MODEL_PROVIDER: z.enum(["local", "hosted"]),
  LOCAL_BASE_URL: setting,
  LOCAL_MODEL: setting,
  LOCAL_FAST_BASE_URL: setting,
  LOCAL_FAST_MODEL: setting,
  LOCAL_API_KEY: setting,
  HOSTED_BASE_URL: setting,
  HOSTED_MODEL: setting,
  HOSTED_API_KEY: setting,
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(20000),
});
type Settings = z.infer<typeof settingsSchema>;
type Env = Record<string, string | undefined>;
export type ModelProvider = Settings["MODEL_PROVIDER"];

function readSettings(env: Env, chosen: ModelProvider | null): Settings {
  // An empty variable is a variable that is not set.
  const filled = Object.fromEntries(
    Object.keys(settingsSchema.shape).map((name) => [name, env[name]?.trim() || undefined]),
  );
  // Web requests always provide a verified choice. CLI runs use MODEL_PROVIDER.
  const parsed = settingsSchema.safeParse(chosen === null ? filled : { ...filled, MODEL_PROVIDER: chosen });
  if (parsed.success) return parsed.data;
  // Names only: a message must never carry a value, which may be a key.
  const names = [...new Set(parsed.error.issues.map((issue) => issue.path.join(".")))];
  throw new AiError("ai_unreachable", `Model settings cannot be used: ${names.join(", ")}`);
}

type Target = {
  provider: Settings["MODEL_PROVIDER"];
  baseUrl: string | undefined;
  model: string | undefined;
  apiKey: string | undefined;
};

/** `/v1` and `/v1/` are one server: the same address must compare equal. */
const withoutEndSlash = (url: string | undefined) => url?.replace(/\/+$/, "");

/** The server and model of a job: Interpret has the accurate model, Pitch and Extract the fast one. */
function targetOf(job: Job, s: Settings): Target {
  if (s.MODEL_PROVIDER === "hosted") {
    const baseUrl = withoutEndSlash(s.HOSTED_BASE_URL);
    return { provider: "hosted", baseUrl, model: s.HOSTED_MODEL, apiKey: s.HOSTED_API_KEY };
  }
  const fast = job !== "interpret";
  return {
    provider: "local",
    baseUrl: withoutEndSlash((fast ? s.LOCAL_FAST_BASE_URL : undefined) ?? s.LOCAL_BASE_URL),
    model: (fast ? s.LOCAL_FAST_MODEL : undefined) ?? s.LOCAL_MODEL,
    apiKey: s.LOCAL_API_KEY,
  };
}

const completionSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string() }) })).min(1),
});

export type ModelClientDeps = { env: Env; fetch: typeof fetch; log: (line: string) => void };

/**
 * The provider chosen in the interface travels with each request, in a cookie
 * of the browser: the Worker in production runs many isolates that share no
 * memory, so a choice kept on the server would be lost between requests.
 * `forRequest` reads it once; every call made while handling that request sees it.
 */
type ProviderStore = { get: () => ModelProvider | null; set: (provider: ModelProvider | null) => void };
type Choice = { provider: ModelProvider | null };
const KEY = "__globalConnectModelProvider";
// On globalThis: one store, also when the bundler loads this file more than once.
const requestChoice = ((globalThis as Record<string, unknown>)[KEY] ??= new AsyncLocalStorage<Choice>()) as AsyncLocalStorage<Choice>;
const requestStore: ProviderStore = {
  get: () => requestChoice.getStore()?.provider ?? null,
  set: (provider) => {
    const choice = requestChoice.getStore();
    if (choice) choice.provider = provider;
  },
};

/** Runs the handling of one request with the provider its browser chose. */
export function forRequest<T>(request: Request, run: () => Promise<T>): Promise<T> {
  return requestChoice.run({ provider: providerSession(request).provider }, run);
}
/** A store of its own, for a client made in a test. */
export function memoryProviderStore(): ProviderStore {
  let chosen: ModelProvider | null = null;
  return { get: () => chosen, set: (provider) => (chosen = provider) };
}

export function createModelClient(deps: ModelClientDeps & { providers?: ProviderStore }) {
  const providers = deps.providers ?? memoryProviderStore();
  const managedLocal = () => deps.env.LOCAL_MODEL_MANAGER === "true" &&
    (providers.get() ?? deps.env.MODEL_PROVIDER) === "local";

  async function prepareModel(job: Job, system: string) {
    if (!managedLocal()) return "disabled";
    const { baseUrl, apiKey, model } = targetOf(job, readSettings(deps.env, "local"));
    if (!baseUrl || !model) throw new AiError("ai_unreachable", "Missing Local configuration");
    const response = await deps.fetch(`${baseUrl}/gc/prepare`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) },
      body: JSON.stringify({ model, system }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new AiError("ai_unreachable", "Local preparation failed");
    return z.strictObject({ state: z.enum(["preparing", "ready"]) }).parse(await response.json()).state;
  }

  /** Steps 1 and 2: one request, and the text of the first choice ("" when there is none). */
  async function chat(target: Target, system: string, user: string, temperature: number, timeoutMs: number, job?: Job) {
    const { provider, baseUrl, model, apiKey } = target;
    if (!baseUrl || !model || (provider === "hosted" && !apiKey)) {
      throw new AiError("ai_unreachable", `The ${provider} provider needs a base URL, a model and, when hosted, a key`);
    }
    let body: string;
    try {
      const managed = job && managedLocal();
      const send = () => deps.fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
          // Claude models refuse a temperature below 1 through the OpenAI-compatible endpoint; a hosted model keeps its own.
          ...(provider === "hosted" ? {} : { temperature }),
          ...(managed ? { gc_wait: true } : {}),
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      let response = await send();
      // A 202 with this exact body guarantees that generation has not started.
      // Poll with the system prompt alone. Never retry ambiguous failures.
      if (managed && response.status === 202) {
        z.strictObject({ state: z.literal("preparing") }).parse(await response.json());
        const deadline = Date.now() + 240000;
        do {
          if (Date.now() + 2500 >= deadline) throw new AiError("ai_timeout", "Local preparation timed out");
          await new Promise((resolve) => setTimeout(resolve, 2500));
        } while (await prepareModel(job, system) === "preparing");
        response = await send();
        if (response.status === 202) throw new AiError("ai_unreachable", "Worker restarted");
      }
      // Before the body is read: an error page that never finishes is a refusal, not a timeout.
      if (!response.ok) {
        throw new AiError("ai_unreachable", `The Model Provider answered with status ${response.status}`);
      }
      if (response.headers.get("content-type")?.toLowerCase().includes("text/html")) {
        throw new AiError("ai_unreachable", "Expected a model response");
      }
      body = await response.text();
    } catch (error) {
      if (error instanceof AiError) throw error;
      const name = (error as { name?: string } | null)?.name;
      if (name === "TimeoutError" || name === "AbortError") {
        throw new AiError("ai_timeout", `No answer from the Model Provider within ${timeoutMs} ms`);
      }
      throw new AiError("ai_unreachable", "The Model Provider could not be reached");
    }
    try {
      return completionSchema.parse(JSON.parse(body)).choices[0].message.content;
    } catch {
      throw new AiError("ai_unreachable", "Invalid Model Provider response");
    }
  }

  /** Step 6. Never the key, never the address. */
  function log(job: string, target: Target | null, started: number, outcome: string, validation = "") {
    const durationMs = Math.round(performance.now() - started);
    deps.log(
      `[ai] job=${job} provider=${target?.provider ?? "?"} model=${target?.model ?? "?"} durationMs=${durationMs} outcome=${outcome}${validation}`,
    );
  }

  /**
   * The one function every job uses. Returns what the schema of the job accepts, or throws an AiError.
   * `sameRequest` compares the rejected text with its valid correction: a correction may not turn into another request.
   */
  async function callModel<T>(request: {
    job: Job; system: string; user: string; schema: z.ZodType<T>; sameRequest?: (rejected: string, corrected: string) => boolean;
  }): Promise<T> {
    const started = performance.now();
    let target: Target | null = null;
    let outcome = "ok";
    let validation = "";
    try {
      const settings = readSettings(deps.env, providers.get());
      target = targetOf(request.job, settings);
      let user = request.user;
      let rejected: string | undefined;
      for (let attempt = 1; ; attempt++) {
        const text = await chat(target, request.system, user, TEMPERATURE[request.job], settings.AI_TIMEOUT_MS, request.job);
        const answer = readAnswer(text, request.schema);
        if (answer.ok && rejected !== undefined && request.sameRequest?.(rejected, text) === false) {
          throw new AiError("ai_invalid_output", "The model's correction changed the request");
        }
        if (answer.ok) return answer.data;
        if (request.job === "pitch") validation += ` attempt${attempt}=${answer.rules.join(",")}`;
        if (attempt === 2) {
          throw new AiError("ai_invalid_output", `The model's answer failed validation twice:\n${answer.problems}`);
        }
        // Step 5: once more, with what was wrong.
        rejected = text;
        user = `${request.user}\n\nYour previous answer was rejected. Correct these errors and answer again with one JSON object only:\n${answer.problems}`;
      }
    } catch (error) {
      outcome = error instanceof AiError ? error.code : "internal";
      throw error;
    } finally {
      log(request.job, target, started, outcome, validation);
    }
  }

  /** One minimal call to each model; one call when both jobs use the same server and model. */
  async function modelStatus(): Promise<AiStatus> {
    const settings = readSettings(deps.env, providers.get());
    const main = targetOf("interpret", settings);
    const fast = targetOf("pitch", settings);

    const check = async (target: Target) => {
      const started = performance.now();
      try {
        const text = await chat(target, "Answer with the single word: ok", "ok", 0, settings.AI_TIMEOUT_MS);
        // A login page or an empty body also comes with status 200; only a completion is a model answering.
        if (text.trim() === "") throw new AiError("ai_unreachable", "The Model Provider answered without a completion");
        log("status", target, started, "ok");
        return { reachable: true, latencyMs: Math.round(performance.now() - started) };
      } catch (error) {
        log("status", target, started, error instanceof AiError ? error.code : "internal");
        return { reachable: false, latencyMs: null };
      }
    };

    const same = main.baseUrl === fast.baseUrl && main.model === fast.model;
    const [first, second] = await Promise.all([check(main), same ? null : check(fast)]);
    return {
      provider: main.provider,
      model: main.model ?? "",
      reachable: first.reachable,
      latencyMs: first.latencyMs,
      fastModel: fast.model ?? "",
      fastReachable: (second ?? first).reachable,
      fastLatencyMs: (second ?? first).latencyMs,
    };
  }

  /** The provider every job of this request uses: the one chosen in the interface, else MODEL_PROVIDER. */
  function currentProvider(): ModelProvider {
    return providers.get() ?? readSettings(deps.env, null).MODEL_PROVIDER;
  }

  /** Every later job of this request goes to this provider. */
  function chooseProvider(provider: ModelProvider): ModelProvider {
    providers.set(provider);
    return provider;
  }

  // Keep the address and credentials inside the client, even when settings change at runtime.
  function interpretModelIdentity() {
    const settings = readSettings(deps.env, providers.get());
    const identity = [targetOf("interpret", settings), TEMPERATURE.interpret, settings.AI_TIMEOUT_MS];
    return createHash("sha256").update(JSON.stringify(identity)).digest("hex");
  }

  return { callModel, modelStatus, currentProvider, chooseProvider, interpretModelIdentity, managedLocal, prepareModel };
}

const client = createModelClient({
  env: process.env,
  fetch: (input, init) => fetch(input, init),
  log: (line) => console.info(line),
  providers: requestStore,
});
export const { callModel, modelStatus, currentProvider, interpretModelIdentity, managedLocal, prepareModel } = client;
