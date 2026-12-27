import { afterEach, describe, expect, it, vi } from "vitest";
import { extract, getOpportunities, interpret } from "./api-client";
import { isPreparing, startPreparation } from "./preparation";
import { defaultQuery } from "../shared/api";

const success = () => Response.json({ query: defaultQuery(), warnings: [] });
let stop: (() => void) | undefined;

afterEach(() => {
  stop?.();
  stop = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Browser request recovery", () => {
  it.each([
    [200, "ai_unreachable"], [502, "ai_unreachable"], [408, "ai_timeout"],
    [504, "ai_timeout"], [524, "ai_timeout"],
  ])("handles gateway HTML with status %i without replaying a request", async (status, code) => {
    const fetch = vi.fn(async () => new Response("<html>login</html>", { status }));
    vi.stubGlobal("fetch", fetch);
    await expect(interpret("only on TikTok", "en")).rejects.toMatchObject({ code });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("preserves known errors, rejects malformed answers and never exposes arbitrary error codes", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({ error: { code: "ai_invalid_output", message: "x" } }, { status: 502 }))
      .mockResolvedValueOnce(Response.json({ error: { code: "bad-key", message: "x" } }, { status: 502 }))
      .mockResolvedValueOnce(Response.json({ query: null }))
      .mockResolvedValueOnce(Response.json({ opportunities: [] })));
    await expect(interpret("test", "en")).rejects.toMatchObject({ code: "ai_invalid_output" });
    await expect(interpret("test", "en")).rejects.toMatchObject({ code: "ai_unreachable" });
    await expect(interpret("test", "ro")).rejects.toMatchObject({ code: "ai_invalid_output" });
    await expect(getOpportunities(defaultQuery())).rejects.toMatchObject({ code: "internal" });
  });

  it("bounds a stalled response body and distinguishes an explicit stop", async () => {
    const timeout = new AbortController();
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(timeout.signal);
    const fetch = vi.fn(async (_: string, { signal }: RequestInit) =>
      new Response(new ReadableStream({ start: controller => signal!.addEventListener("abort", () => controller.error(signal!.reason)) })));
    vi.stubGlobal("fetch", fetch);
    const controller = new AbortController();
    const cancelled = interpret("test", "ro", undefined, controller.signal);
    const timed = interpret("test", "ro");
    await Promise.resolve();
    controller.abort();
    timeout.abort();
    await expect(cancelled).rejects.toMatchObject({ name: "AbortError" });
    await expect(timed).rejects.toMatchObject({ code: "ai_timeout" });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("distinguishes a known rejection from a lost Extract response", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      error: { code: "ai_invalid_output", message: "Invalid response" },
    }, { status: 502 })));
    await expect(extract("Alina Eremia", "ro")).rejects.toMatchObject({ code: "ai_invalid_output", uncertain: false });
  });

  it("does not submit Extract again after a connection loss", async () => {
    const fetch = vi.fn().mockRejectedValue(new TypeError("disconnected"));
    vi.stubGlobal("fetch", fetch);
    await expect(extract("Alina Eremia", "ro")).rejects.toMatchObject({ code: "ai_unreachable", uncertain: true });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

async function preparing() {
  vi.useFakeTimers();
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("document", new EventTarget());
  const request = vi.fn(async () => success());
  const lease = vi.fn(async () => Response.json({ state: "preparing" }));
  vi.stubGlobal("fetch", (url: string) => url.endsWith("/prepare") ? lease() : request());
  stop = startPreparation("/app");
  await vi.advanceTimersByTimeAsync(0);
  expect(isPreparing()).toBe(true);
  return { request, lease };
}

describe("Local preparation", () => {
  it("holds the question for 30 seconds, sends once and resumes the normal renewal interval", async () => {
    const { request, lease } = await preparing();
    const answer = interpret("Cu cine a cântat Smiley?", "ro");
    await vi.advanceTimersByTimeAsync(29999);
    expect(request).not.toHaveBeenCalled();
    lease.mockResolvedValueOnce(Response.json({ state: "ready" }));
    await vi.advanceTimersByTimeAsync(1);
    expect((await answer).warnings).toEqual([]);
    expect(request).toHaveBeenCalledTimes(1);
    expect(isPreparing()).toBe(false);
    await vi.advanceTimersByTimeAsync(50000);
    expect(lease).toHaveBeenCalledTimes(13);
  });

  it("never sends a stopped draft or a question from an old lease", async () => {
    const { request } = await preparing();
    const controller = new AbortController();
    const first = interpret("previous draft", "en", undefined, controller.signal);
    const second = interpret("next draft", "en");
    controller.abort();
    stop!();
    await expect(first).rejects.toMatchObject({ name: "AbortError" });
    await expect(second).rejects.toMatchObject({ code: "ai_unreachable" });
    expect(request).not.toHaveBeenCalled();
  });

  it("fails safely when a renewal returns a gateway page", async () => {
    const { request, lease } = await preparing();
    lease.mockResolvedValueOnce(new Response("<html>Bad gateway</html>"));
    const failed = expect(interpret("test", "ro")).rejects.toMatchObject({ code: "ai_unreachable" });
    await vi.advanceTimersByTimeAsync(2500);
    await failed;
    expect(request).not.toHaveBeenCalled();
  });

  it("discards a timed-out draft before a late ready response", async () => {
    const { request, lease } = await preparing();
    const deadline = new AbortController();
    vi.spyOn(AbortSignal, "timeout").mockReturnValueOnce(deadline.signal);
    const answer = interpret("test", "ro");
    deadline.abort();
    await expect(answer).rejects.toMatchObject({ code: "ai_timeout" });
    lease.mockResolvedValueOnce(Response.json({ state: "ready" }));
    await vi.advanceTimersByTimeAsync(2500);
    expect(request).not.toHaveBeenCalled();
  });
});
