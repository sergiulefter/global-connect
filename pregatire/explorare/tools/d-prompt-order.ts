// D: de ce diferă hash-ul promptului seed vs Neon? Testez: același seed, rânduri sortate ca în Neon.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { interpretSystemMessage } from "../../../src/server/ai/interpretPrompt";
import { today } from "../../../src/server/today";
const h = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 12);
const seed = JSON.parse(readFileSync(process.argv[2], "utf8")).data;
const neon = JSON.parse(readFileSync(process.argv[3], "utf8")).data;
const date = today();
const pa = interpretSystemMessage(seed, date), pn = interpretSystemMessage(neon, date);
console.log("seed", h(pa), pa.length, "neon", h(pn), pn.length);
// seed re-ordonat: aceeași ordine a ID-urilor ca în Neon pentru fiecare tabel cu id
const re = JSON.parse(JSON.stringify(seed));
for (const t of Object.keys(re)) {
  const rows = re[t]; if (!rows.length || !rows[0].id) continue;
  const pos = new Map(neon[t].map((r: { id?: string }, i: number) => [r.id, i]));
  rows.sort((a: { id?: string }, b: { id?: string }) => (pos.get(a.id) as number) - (pos.get(b.id) as number));
}
const pr = interpretSystemMessage(re, date);
console.log("seed ordonat ca Neon", h(pr), pr.length, pr === pn ? "IDENTIC cu Neon" : "diferă");
if (pr !== pn) { const al = pr.split("\n"), bl = pn.split("\n"); for (let i = 0; i < Math.max(al.length, bl.length); i++) if (al[i] !== bl[i]) { console.log("L", i, "\nseed:", al[i]?.slice(0, 300), "\nneon:", bl[i]?.slice(0, 300)); break; } }
// unde diferă promptul original
const al = pa.split("\n"), bl = pn.split("\n");
let n = 0; for (let i = 0; i < Math.max(al.length, bl.length) && n < 4; i++) if (al[i] !== bl[i]) { n++; console.log("diff line", i, "\n seed:", al[i]?.slice(0, 250), "\n neon:", bl[i]?.slice(0, 250)); }
