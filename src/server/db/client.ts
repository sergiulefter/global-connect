import { existsSync } from "node:fs";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

// The Store: one PostgreSQL database, read and written through Drizzle.

export type Db = NodePgDatabase<typeof schema>;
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
  return { db: drizzle(pool, { schema }), close: () => pool.end() };
}

const globalForDb = globalThis as typeof globalThis & { __globalConnectDb?: Db };

/** Shared connection pool for Next.js route handlers; cached across dev HMR reloads. */
export function getDb(): Db {
  if (!globalForDb.__globalConnectDb) {
    const pool = new Pool({ connectionString: databaseUrl() });
    globalForDb.__globalConnectDb = drizzle(pool, { schema });
  }
  return globalForDb.__globalConnectDb;
}
