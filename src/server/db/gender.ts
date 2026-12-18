import { existsSync } from "node:fs";
import { Pool } from "pg";
import { z } from "zod";
import { genderSchema } from "../../shared/enums";
import { loadDataset } from "./seedFiles";

// One additive migration. Never pass the owner URL to the runtime pool.
async function main() {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== "--apply")) throw new Error("Expected --apply or no arguments");
  const apply = args.includes("--apply");
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const runtime = new URL(process.env.DATABASE_URL!);
  const target = new URL(process.env.DATABASE_OWNER_URL || runtime.href);
  const endpoint = (url: URL) => url.hostname.replace("-pooler.", ".") + url.pathname;
  if (endpoint(target) !== endpoint(runtime)) throw new Error("Owner and runtime must point to the same Neon endpoint and database.");
  const seed = loadDataset("data/seed").talents;
  const pool = new Pool({ connectionString: target.href, max: 1 });
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("set local lock_timeout = '5s'");
    const { rows: [meta] } = await client.query("select data_version from meta where id = 1 for update");
    const { rows: [schema] } = await client.query(`
      select exists(select from pg_attribute where attrelid = 'talents'::regclass
        and attname = 'gender' and not attisdropped) as migrated`);
    const rows = z.array(z.object({
      id: z.string(), name: z.string(), bio: z.string().nullable(), gender: genderSchema.nullable(),
    })).parse((await client.query("select id, name, bio, to_jsonb(t)->>'gender' as gender from talents t for update")).rows);
    const byId = new Map(rows.map((t) => [t.id, t]));
    const changes = [];
    for (const { id, name, bio, gender } of seed) {
      const row = byId.get(id);
      if (!row || row.name !== name || row.bio !== bio || (row.gender && row.gender !== gender)) {
        throw new Error(`Reconcile ${id} with the live catalogue before migration.`);
      }
      if (!row.gender && gender) changes.push({ id, gender });
    }
    if (apply && (!schema.migrated || changes.length)) {
      if (!schema.migrated) await client.query(`alter table talents add column gender text
        constraint talents_gender check (gender in ('female','male','non_binary'))`);
      const result = await client.query(`update talents t set gender = v.gender
        from jsonb_to_recordset($1::jsonb) as v(id text, gender text)
        where t.id = v.id and t.gender is null`, [JSON.stringify(changes)]);
      if (result.rowCount !== changes.length) throw new Error("Gender update incomplete");
      await client.query("update meta set data_version = data_version + 1 where id = 1");
    }
    const version = meta.data_version + Number(apply && (!schema.migrated || changes.length > 0));
    await client.query(apply ? "commit" : "rollback");
    console.log({ apply, addColumn: !schema.migrated, changes: changes.length, version });
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error("Gender migration failed", error.code ?? (error.message.startsWith("Reconcile ") ? error.message : "Check the database settings."));
  process.exitCode = 1;
});
