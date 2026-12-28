import { expect, it, vi } from "vitest";
import { regressionQueue } from "./regressionQueue";

const pass = (id: string) => ({ id, kind: "probe" as const, pass: true, ms: 0 });

it("runs four independent conversations, records isolated traces and publishes in input order", async () => {
  const started: string[] = [];
  const publish = vi.fn();
  const gate = Promise.withResolvers<void>();
  const queue = regressionQueue(true, async (_, body) => body, publish, vi.fn());
  for (const id of ["a", "b", "c", "d", "e"]) {
    queue.check(id, async (request, trace) => {
      started.push(id);
      await request("/api/ai/interpret", id);
      if (id === "a") await gate.promise;
      await request("/api/opportunities", id);
      trace.push(id);
      return pass(id);
    });
  }
  const done = queue.flush();
  expect(started).toEqual(["a", "b", "c", "d"]);
  gate.resolve();
  await done;
  expect(publish.mock.calls.map(([entry]) => entry)).toEqual(started.map(id => ({
    row: pass(id), trace: [
      { path: "/api/ai/interpret", body: id, result: id },
      { path: "/api/opportunities", body: id, result: id }, id,
    ],
  })));
  expect(started).toHaveLength(5);
});

it("isolates Pitch chains between parallel cases and flushes the next section separately", async () => {
  const events: string[] = [];
  const queue = regressionQueue(true, async path => events.push(path), vi.fn(), vi.fn());
  queue.inspect("before", async () => { await Promise.resolve(); events.push("before"); });
  queue.check("chain", async request => {
    await request("/api/ai/pitch");
    await request("/api/ai/pitch");
    return pass("chain");
  }, true);
  queue.inspect("after", async () => events.push("after"));
  await queue.flush();
  expect(events).toEqual(["before", "/api/ai/pitch", "/api/ai/pitch", "after"]);
  queue.inspect("unsafe", request => request("/api/ai/pitch"));
  await expect(queue.flush()).rejects.toThrow("exclusive");
  expect(events).toHaveLength(4);
});

it("records individual errors once, continuing with the next check", async () => {
  const publish = vi.fn();
  const local = vi.fn(async () => { throw Error("ai_timeout"); });
  const queue = regressionQueue(true, local, publish, vi.fn());
  queue.inspect("review", request => request("/api/ai/interpret"));
  queue.check("graded", async request => { await request("/api/ai/interpret"); return pass("graded"); });
  queue.check("next", async () => pass("next"));
  await queue.flush();
  expect(local).toHaveBeenCalledTimes(2);
  expect(publish.mock.calls.map(([entry]) => entry)).toMatchObject([
    { id: "review", error: "ai_timeout" },
    { row: { id: "graded", pass: false, error: "ai_timeout" }, trace: [] },
    { row: pass("next") },
  ]);
});

it("checks the Store every 25 cases across sections before starting more work", async () => {
  const job = vi.fn(async () => null);
  const queue = regressionQueue(true, vi.fn(), vi.fn(), async () => { throw Error("Data Version changed"); });
  for (let i = 0; i < 10; i++) queue.inspect(String(i), job);
  await queue.flush();
  for (let i = 10; i < 30; i++) queue.inspect(String(i), job);
  await expect(queue.flush()).rejects.toThrow("Data Version changed");
  expect(job).toHaveBeenCalledTimes(25);
});

it("keeps structured runs serial and omits traces", async () => {
  const publish = vi.fn();
  const events: string[] = [];
  const queue = regressionQueue(false, vi.fn(), publish, vi.fn());
  for (const id of ["a", "b"]) queue.check(id, async () => {
    events.push(id);
    await Promise.resolve();
    events.push(id);
    return pass(id);
  });
  await queue.flush();
  expect(events).toEqual(["a", "a", "b", "b"]);
  expect(publish).toHaveBeenCalledWith({ row: pass("b") });
});
