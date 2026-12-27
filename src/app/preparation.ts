import { z } from "zod";

// One page lease per tab. Only an explicit "preparing" holds submissions.
// A missing initial heartbeat still leaves the normal server path usable.
const reply = z.strictObject({ state: z.enum(["preparing", "ready", "disabled"]) });
type State = "preparing" | "ready" | "failed" | "stopped";
let state: State = "stopped";
const listeners = new Set<() => void>();

export function subscribePreparation(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export const isPreparing = () => state === "preparing";

function publish(next: State) {
  state = next;
  listeners.forEach(listener => listener());
}

export function waitForPreparation(signal: AbortSignal) {
  signal.throwIfAborted();
  if (!isPreparing()) return;
  return new Promise<void>((resolve, reject) => {
    const changed = () => {
      if (isPreparing() && !signal.aborted) return;
      unsubscribe();
      signal.removeEventListener("abort", changed);
      if (signal.aborted) reject(signal.reason);
      else if (state === "ready") resolve();
      else reject(new Error("Local preparation interrupted"));
    };
    const unsubscribe = subscribePreparation(changed);
    signal.addEventListener("abort", changed);
  });
}

export function startPreparation(page: "/app" | "/app/edit") {
  const controller = new AbortController();
  const { signal } = controller;
  let timer: ReturnType<typeof setTimeout>;
  let pending = false;
  const renew = async () => {
    if (pending || signal.aborted) return;
    clearTimeout(timer);
    pending = true;
    try {
      const response = await fetch("/api/ai/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ page }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      });
      if (!response.ok) throw Error("Preparation failed");
      const { state: next } = reply.parse(await response.json());
      if (!signal.aborted) publish(next === "disabled" ? "stopped" : next);
    } catch {
      if (!signal.aborted) publish("failed");
    } finally {
      pending = false;
      if (!signal.aborted) timer = setTimeout(renew, isPreparing() ? 2500 : 60000);
    }
  };
  const resume = () => { if (!document.hidden) void renew(); };
  void renew();
  window.addEventListener("pageshow", resume);
  document.addEventListener("visibilitychange", resume);
  return () => {
    controller.abort();
    clearTimeout(timer);
    window.removeEventListener("pageshow", resume);
    document.removeEventListener("visibilitychange", resume);
    publish("stopped");
  };
}
