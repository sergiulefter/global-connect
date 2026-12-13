import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    env: { MODEL_PROVIDER: "local" },
    include: ["src/**/*.test.ts"],
    maxWorkers: 4,
    passWithNoTests: true,
  },
});
