import { responseError, type Measurement, type RequestApp } from "./evaluation";

type Check = (request: RequestApp, trace: unknown[]) => Promise<Measurement>;
type Inspect = (request: RequestApp) => Promise<unknown>;
type Entry = { row: Measurement; trace?: unknown[] }
  | { id: string; review: boolean; comparison: unknown }
  | { id: string; error: string };
type Task = { id: string; exclusive: boolean } & ({ check: Check } | { inspect: Inspect });

export function regressionQueue(live: boolean, local: RequestApp, publish: (entry: Entry) => void,
  checkpoint: () => Promise<void>) {
  const pending: Task[] = [];
  let count = 0;

  async function execute(task: Task): Promise<Entry> {
    const trace: unknown[] = [];
    const request: RequestApp = async (path, body) => {
      // Pitch clears a process-wide cache. Only isolated cases may call it.
      if (path === "/api/ai/pitch" && !task.exclusive) throw Error("Pitch requires an exclusive case");
      const result = await local(path, body);
      if (live && "check" in task) trace.push({ path, body, result });
      return result;
    };
    const begin = performance.now();
    let row: Measurement;
    try {
      if ("inspect" in task) return { id: task.id, review: live, comparison: await task.inspect(request) };
      row = await task.check(request, trace);
    } catch (error) {
      const code = responseError(error);
      if ("inspect" in task) return { id: task.id, error: code };
      row = { id: task.id, kind: "probe", ms: Math.round(performance.now() - begin), pass: false, error: code };
    }
    return live ? { row, trace } : { row };
  }

  async function runBlock(tasks: Task[]) {
    let next = 0, written = 0;
    const finished: Entry[] = [];
    async function worker() {
      while (next < tasks.length) {
        const index = next++;
        try {
          finished[index] = await execute(tasks[index]);
          // A slow case must not reorder the report or mix two conversations.
          while (finished[written]) publish(finished[written++]);
        } catch (error) {
          next = tasks.length;
          throw error;
        }
      }
    }
    // Drain in-flight requests before closing the report on a fatal error.
    const workers = Array.from({ length: Math.min(live ? 4 : 1, tasks.length) }, worker);
    for (const result of await Promise.allSettled(workers)) {
      if (result.status === "rejected") throw result.reason;
    }
  }

  async function flush() {
    while (pending.length) {
      const exclusive = pending.findIndex(task => task.exclusive);
      const available = exclusive < 0 ? pending.length : Math.max(1, exclusive);
      const block = pending.splice(0, Math.min(available, 25 - count % 25));
      await runBlock(block);
      count += block.length;
      if (count % 25 === 0) await checkpoint();
    }
  }

  return {
    check(id: string, check: Check, exclusive = false) { pending.push({ id, check, exclusive }); },
    inspect(id: string, inspect: Inspect) { pending.push({ id, inspect, exclusive: false }); },
    flush,
  };
}
