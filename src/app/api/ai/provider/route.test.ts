import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { currentProvider, forRequest } from "@/server/ai/modelClient";
import { modelProviderAnswerSchema } from "@/shared/aiStatus";
import { GET, POST } from "./route";

const url = "https://app.test/api/ai/provider";
const password = "test access";
const request = (cookie = "") => new Request(url, { headers: { cookie } });
const select = (body: unknown, headers: Record<string, string> = {}) => POST(new Request(url, {
  method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body),
}));
const provider = async (cookie?: string) =>
  modelProviderAnswerSchema.parse(await (await GET(request(cookie))).json()).provider;

beforeEach(() => {
  vi.stubEnv("MODEL_PROVIDER", "hosted");
  vi.stubEnv("HOSTED_ACCESS_PASSWORD", password);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

it("defaults every web request to local, including old and unsigned choices", async () => {
  for (const value of ["", "gc_model_provider=local", "theme=dark; gc_model_provider=hosted", "gc_model_provider=other"]) {
    expect(await provider(value)).toBe("local");
    expect(await forRequest(request(value), async () => currentProvider())).toBe("local");
  }
});

it("only unlocks hosted after verification, with a session cookie and no password in the response", async () => {
  const response = await select({ provider: "hosted", password });
  const cookie = response.headers.get("set-cookie")!;
  expect(response.status).toBe(200);
  expect(cookie).toContain("HttpOnly");
  expect(cookie).toContain("SameSite=Strict");
  expect(cookie).toContain("Secure");
  expect(cookie).not.toMatch(/Expires|Max-Age/);
  expect(cookie).not.toContain(password);
  expect(await response.json()).toEqual({ provider: "hosted", expiresInMs: 8 * 3600_000 });
  const value = cookie.split(";")[0];
  expect(await provider("theme=dark; " + value)).toBe("hosted");
  expect(await provider("x_" + value)).toBe("local");
  const tampered = value.slice(0, -1) + (value.endsWith("a") ? "b" : "a");
  expect(await provider(tampered)).toBe("local");
  expect(await provider()).toBe("local");
  const clear = await select({ provider: "local" }, { cookie: value });
  expect(clear.headers.get("set-cookie")).toContain("gc_model_provider=; Path=/");
  expect(clear.headers.get("set-cookie")).toContain("Max-Age=0");
  expect(await clear.json()).toEqual({ provider: "local" });
});

it("enforces the lifetime server-side and invalidates access when the password changes", async () => {
  vi.useFakeTimers();
  const response = await select({ provider: "hosted", password });
  const value = response.headers.get("set-cookie")!.split(";")[0];
  vi.stubEnv("HOSTED_ACCESS_PASSWORD", "rotated");
  expect(await provider(value)).toBe("local");
  vi.stubEnv("HOSTED_ACCESS_PASSWORD", password);
  vi.advanceTimersByTime(8 * 3600_000 - 1);
  expect(await provider(value)).toBe("hosted");
  vi.advanceTimersByTime(1);
  expect(await provider(value)).toBe("local");
});

it("rejects incorrect passwords, missing configuration, malformed and cross-site requests", async () => {
  for (const supplied of [undefined, "", "wrong"]) {
    const response = await select({ provider: "hosted", password: supplied });
    expect(response.status).toBe(403);
    expect(response.headers.has("set-cookie")).toBe(false);
  }
  expect((await select({ provider: "hosted", password: 1 })).status).toBe(400);
  expect((await select({ provider: "local", password })).status).toBe(400);
  expect((await select({ provider: "hosted", password }, { "Sec-Fetch-Site": "cross-site" })).status).toBe(400);
  expect((await select({ provider: "hosted", password }, { "Content-Type": "text/plain" })).status).toBe(400);
  for (const value of [undefined, "   "]) {
    vi.stubEnv("HOSTED_ACCESS_PASSWORD", value);
    const response = await select({ provider: "hosted", password });
    expect(response.status).toBe(503);
    expect(response.headers.has("set-cookie")).toBe(false);
    expect((await select({ provider: "local" })).status).toBe(200);
  }
});

it("temporarily limits repeated failures without blocking another browser address", async () => {
  vi.useFakeTimers();
  const headers = { "CF-Connecting-IP": "192.0.2.1" };
  for (let i = 0; i < 8; i++) expect((await select({ provider: "hosted", password: "wrong" }, headers)).status).toBe(403);
  const body = { provider: "hosted", password };
  expect((await select(body, headers)).status).toBe(429);
  expect((await select(body, { "CF-Connecting-IP": "192.0.2.2" })).status).toBe(200);
  vi.advanceTimersByTime(60_000);
  expect((await select(body, headers)).status).toBe(200);
});
