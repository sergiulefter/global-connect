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

/** Opens a connection pool. The caller closes it: a script must, or it never exits. */
export function openDb(): { db: Db; close: () => Promise<void> } {
  const pool = new Pool({ connectionString: databaseUrl() });
  // A connection that waits in the pool can be closed by the database (a
  // restart, an idle timeout). With no listener that error is thrown outside
  // every request. The pool drops the connection itself; the next read opens
  // a new one. Only the code and the message: never the connection string.
  pool.on("error", (error: Error & { code?: string }) => {
    console.error(`[db] idle connection lost: ${error.code ?? "no code"} ${error.message}`);
  });
  return { db: drizzle(pool, { schema }), close: () => pool.end() };
}

/**
 * The one connection pool of the running app. Kept on `globalThis`: in
 * development Next.js loads this module again after every change, and each
 * copy would otherwise open a pool of its own.
 */
const held = globalThis as { globalConnectDb?: Db };
export function getDb(): Db {
  return (held.globalConnectDb ??= openDb().db);
}
