// Verifică: seed sortat după id dă același prompt Interpret ca Neon?
import { createHash } from "node:crypto";
import { loadDataset } from "../../../src/server/db/seedFiles";
import { interpretSystemMessage } from "../../../src/server/ai/interpretPrompt";
import { today } from "../../../src/server/today";
const h = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 12);
const seed = loadDataset("data/seed") as unknown as Record<string, unknown>;
const key = (r: Record<string, unknown>) => String(r.id ?? JSON.stringify(r));
const sorted = Object.fromEntries(Object.entries(seed).map(([k, v]) => [k, Array.isArray(v) ? [...v].sort((a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0) : v]));
console.log("seed brut  ", h(interpretSystemMessage(seed as never, today())));
console.log("seed sortat", h(interpretSystemMessage(sorted as never, today())));
