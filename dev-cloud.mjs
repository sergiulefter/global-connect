import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { z } from "zod";

// Keep database scripts on their usual Store. Only this Next.js child gets the hosted URL.
const { DATABASE_URL } = parseEnv(readFileSync(".env.cloud.local", "utf8"));
if (!z.url({ protocol: /^postgres(ql)?$/ }).safeParse(DATABASE_URL).success) {
  throw new Error("Set DATABASE_URL to a PostgreSQL connection string in .env.cloud.local.");
}

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", ...process.argv.slice(2)], {
  env: { ...process.env, DATABASE_URL },
  stdio: "inherit",
});
server.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
