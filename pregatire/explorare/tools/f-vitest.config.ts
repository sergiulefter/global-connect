import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Agent F: rulează doar src/server/ai/*.test.ts cu f-vitest-setup.ts. Rulare din rădăcina repo-ului:
//   F_TRACE_OUT=pregatire/explorare/tools/out-f-testtrace.jsonl npx vitest run --config pregatire/explorare/tools/f-vitest.config.ts
export default defineConfig({
  root: fileURLToPath(new URL("../../..", import.meta.url)),
  resolve: { alias: { "@": fileURLToPath(new URL("../../../src", import.meta.url)) } },
  test: {
    environment: "node",
    env: { MODEL_PROVIDER: "local" },
    include: ["src/server/ai/*.test.ts"],
    setupFiles: [fileURLToPath(new URL("./f-vitest-setup.ts", import.meta.url))],
    maxWorkers: 2,
    testTimeout: 20000,
  },
});
