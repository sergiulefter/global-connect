// D: scoate data/seed (prin loadDataset) într-un JSON, pentru comparație cu Neon.
import { writeFileSync } from "node:fs";
import { loadDataset } from "../../../src/server/db/seedFiles";
writeFileSync(process.argv[2], JSON.stringify({ data: loadDataset("data/seed") }));
console.log("ok");
