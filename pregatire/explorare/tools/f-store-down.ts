// Agent F: Store-ul nu răspunde. Apelează direct handlerele de rută cu un DATABASE_URL greșit (localhost:1). Nu atinge Neon.
process.env.DATABASE_URL = "postgres://u:p@127.0.0.1:1/db";
process.env.MODEL_PROVIDER = "local";
(async () => {
  const mk = (url: string, body: unknown) => new Request(`http://x${url}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const { POST: interpret } = await import("../../../src/app/api/ai/interpret/route");
  const { POST: prepare } = await import("../../../src/app/api/ai/prepare/route");
  const { GET: meta } = await import("../../../src/app/api/meta/route");
  const log = console.error; console.error = () => {};
  for (const [name, fn] of [
    ["POST /api/ai/interpret", () => interpret(mk("/api/ai/interpret", { text: "Pe ce piese apare Delia?", language: "ro" }))],
    ["POST /api/ai/prepare (manager off)", () => prepare(mk("/api/ai/prepare", { page: "/app" }))],
    ["GET /api/meta", () => meta()],
  ] as const) {
    const t = performance.now();
    try { const r = await fn(); console.log(name, r.status, await r.text(), Math.round(performance.now() - t), "ms"); }
    catch (e) { console.log(name, "THROW", (e as Error).message, Math.round(performance.now() - t), "ms"); }
  }
  console.error = log;
  process.exit(0);
})();
