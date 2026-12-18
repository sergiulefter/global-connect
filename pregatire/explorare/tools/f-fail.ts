// Agent F: ce vede omul când modelul cade. Servere false pe localhost (nu atinge Mac-ul, Neon sau .env.local).
// Rulare: npx tsx pregatire/explorare/tools/f-fail.ts
import http from "node:http";
import { z } from "zod";
import { AiError, createModelClient } from "../../../src/server/ai/modelClient";
import { ERROR_STATUS } from "../../../src/shared/errors";

const schema = z.object({ ok: z.literal(true) });
const ms = (t: number) => Math.round(performance.now() - t);
const chat = (content: string) => JSON.stringify({ choices: [{ message: { content } }] });

type Handler = (req: http.IncomingMessage, res: http.ServerResponse, n: number) => void;
function serve(handler: Handler): Promise<{ url: string; calls: () => number; close: () => void }> {
  let n = 0;
  const server = http.createServer((req, res) => { req.resume(); req.on("end", () => handler(req, res, ++n)); });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => {
    const port = (server.address() as { port: number }).port;
    resolve({ url: `http://127.0.0.1:${port}/v1`, calls: () => n, close: () => { server.closeAllConnections(); server.close(); } });
  }));
}

async function run(name: string, env: Record<string, string>, handler: Handler | null) {
  const srv = handler ? await serve(handler) : null;
  const base = srv ? srv.url : env.LOCAL_BASE_URL;
  const client = createModelClient({
    env: { MODEL_PROVIDER: "local", LOCAL_MODEL: "m", LOCAL_BASE_URL: base, AI_TIMEOUT_MS: "3000", ...env },
    fetch: (i, init) => fetch(i, init), log: () => {},
  });
  const t = performance.now();
  let result: string;
  try { await client.callModel({ job: "interpret", system: "s", user: "u", schema }); result = "OK"; }
  catch (e) { const c = e instanceof AiError ? e.code : "internal"; result = `${c} (HTTP ${ERROR_STATUS[c as keyof typeof ERROR_STATUS]}) "${(e as Error).message.split("\n")[0].slice(0, 80)}"`; }
  console.log(`${name.padEnd(46)} ${String(ms(t)).padStart(6)} ms | apeluri la server: ${srv ? srv.calls() : "-"} | ${result}`);
  srv?.close();
}

(async () => {
  await run("A. port închis (conexiune refuzată)", { LOCAL_BASE_URL: "http://127.0.0.1:1/v1" }, null);
  await run("B. server care nu răspunde (timeout 3 s)", {}, () => { /* niciodată */ });
  await run("C. HTTP 502 de la gateway", {}, (_q, r) => { r.statusCode = 502; r.end("bad gateway"); });
  await run("D. HTTP 200, pagină HTML (Funnel/login)", {}, (_q, r) => { r.setHeader("content-type", "text/html"); r.end("<html>login</html>"); });
  await run("E. JSON invalid de două ori", {}, (_q, r) => r.end(chat("nu e json")));
  await run("F. JSON invalid o dată, apoi valid (retry)", {}, (_q, r, n) => r.end(chat(n === 1 ? "{\"ok\":false}" : "{\"ok\":true}")));
  await run("G. răspunde după 2.5 s (sub timeout)", {}, (_q, r) => setTimeout(() => r.end(chat("{\"ok\":true}")), 2500));
  await run("H. lent 2.5 s + invalid, apoi valid (retry)", {}, (_q, r, n) => setTimeout(() => r.end(chat(n === 1 ? "{}" : "{\"ok\":true}")), 2500));
  await run("I. timeout la primul apel (nu se reîncearcă)", {}, () => { /* niciodată */ });
  await run("J. 202 preparing + manager (după 202 se poll)", { LOCAL_MODEL_MANAGER: "true", AI_TIMEOUT_MS: "3000" }, (q, r, n) => {
    if (q.url?.endsWith("/gc/prepare")) { r.setHeader("content-type", "application/json"); r.end(JSON.stringify({ state: "ready" })); return; }
    if (n === 1) { r.statusCode = 202; r.setHeader("content-type", "application/json"); r.end(JSON.stringify({ state: "preparing" })); return; }
    r.end(chat("{\"ok\":true}"));
  });
})();
