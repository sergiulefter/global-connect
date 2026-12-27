import { existsSync } from "node:fs";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

// The Store: one PostgreSQL database, read and written through Drizzle.

export type Db = NodePgDatabase<typeof schema> & { $client: Pool };
/** A database, or a transaction on it: both can read and write. */
export type DbOrTransaction = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

function databaseUrl(): string {
  // Next.js reads .env.local itself; the seed and reset scripts run without it.
  if (!process.env.DATABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local.");
  return url;
}

const inWorker = globalThis.navigator?.userAgent === "Cloudflare-Workers";

/** Scripts close their pool before exiting. Worker sockets belong to a single request. */
export function openDb(): { db: Db; close: () => Promise<void> } {
  // Release the Worker socket after each query or complete transaction.
  const pool = new Pool({ connectionString: databaseUrl(), connectionTimeoutMillis: 5000, maxUses: inWorker ? 1 : Infinity });
  // A connection that waits in the pool can be closed by the database (a
  // restart, an idle timeout). With no listener that error is thrown outside
  // every request. The pool drops the connection itself; the next read opens
  // a new one. Only the code and the message: never the connection string.
  pool.on("error", (error: Error & { code?: string }) => {
    console.error(`[db] idle connection lost: ${error.code ?? "no code"} ${error.message}`);
  });
  return { db: drizzle(pool, { schema }), close: () => pool.end() };
}

// Local Next.js reloads this module during development. Keep one pool across reloads.
const held = globalThis as { globalConnectDb?: Db };
export function getDb(): Db {
  if (inWorker) return openDb().db;
  return (held.globalConnectDb ??= openDb().db);
}
