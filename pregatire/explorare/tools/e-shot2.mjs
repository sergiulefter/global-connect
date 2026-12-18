// Agent E: capturi cu Chrome headless prin CDP (fără pachete). Profil temporar, doar citire de pe localhost:3000.
// Rulare: node e-shot.mjs <profilDir> <nume> <lățime> <înălțime> <url> [--mobile] [--click "text"]... [--js "expr"]...
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
const [profile, name, w, h, url, ...rest] = process.argv.slice(2);
const mobile = rest.includes("--mobile");
const steps = [];
let query = null;
for (let i = 0; i < rest.length; i++) if (rest[i] === "--query") query = rest[++i];
for (let i = 0; i < rest.length; i++) if (rest[i] === "--js") steps.push(rest[++i]);
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", "--disable-gpu", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets;
for (let i = 0; i < 50; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (targets.find((t) => t.type === "page")) break; } catch {} await sleep(200); }
const page = targets.find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: +w, height: +h, deviceScaleFactor: 1, mobile });
if (mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true });
if (query) {
  await send("Page.navigate", { url: new URL(url).origin + "/app/edit" });
  await sleep(5000);
  await send("Runtime.evaluate", { expression: `localStorage.setItem("global-connect", JSON.stringify({lang:"ro",aiOn:${!rest.includes("--noai")},query:${query},recentQuestions:[]}))` });
}
await send("Page.navigate", { url });
await sleep(9000);
const evalJs = async (expr) => (await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
for (const s of steps) { const v = await evalJs(s); if (v !== undefined) console.log("js ->", JSON.stringify(v).slice(0, 1500)); await sleep(1800); }
const shot0 = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`../e-capturi/${name}-t0.png`, Buffer.from(shot0.result.data, "base64")); await sleep(8000); const shot = await send("Page.captureScreenshot", { format: "png" });
writeFileSync(`../e-capturi/${name}.png`, Buffer.from(shot.result.data, "base64"));
const m = await evalJs(`JSON.stringify({sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, iw: innerWidth})`);
console.log(name, m);
ws.close(); chrome.kill();
