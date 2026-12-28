// Applies new files from migrations/ and, once, copies the data of a connected Supabase project.
// Runs before every Vercel build; a failure stops the build, so the previous version stays live.
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import pg from "pg";
import { assertSupabaseReachable, importFromSupabase, supabaseConnectionString } from "./import-supabase.mjs";

const MIGRATIONS = path.resolve(import.meta.dirname, "../migrations");
const SUPABASE_IMPORT = "supabase-import";

async function migrate(client, env) {
  await client.query("create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())");
  // Two builds may run at the same time.
  await client.query("select pg_advisory_lock(727401)");
  try {
    const { rows } = await client.query("select name from schema_migrations");
    const applied = new Set(rows.map((row) => row.name));

    const once = async (name, work) => {
      if (applied.has(name)) return;
      await client.query("begin");
      try {
        await work();
        await client.query("insert into schema_migrations(name) values($1)", [name]);
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw new Error(`${name}: ${error.message}`, { cause: error });
      }
      console.log(`Applied ${name}`);
    };

    for (const file of (await readdir(MIGRATIONS)).filter((name) => name.endsWith(".sql")).sort()) {
      const sql = await readFile(path.join(MIGRATIONS, file), "utf8");
      await once(file, () => client.query(sql));
    }
    if (!applied.has(SUPABASE_IMPORT)) assertSupabaseReachable(env);
    const supabaseUrl = supabaseConnectionString(env);
    if (supabaseUrl) await once(SUPABASE_IMPORT, () => importFromSupabase(client, supabaseUrl));
    const { rows: [total] } = await client.query("select (select count(*)::int from users) as accounts, (select count(*)::int from bars) as bars");
    console.log(`Database holds ${total.accounts} accounts and ${total.bars} bars`);
  } finally {
    await client.query("select pg_advisory_unlock(727401)");
  }
}

// Migrations need a direct connection: advisory locks do not work through a transaction pooler.
const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL fehlt. Siehe README.");
  process.exit(1);
}
const client = new pg.Client({ connectionString });
await client.connect();
try {
  await migrate(client, process.env);
} finally {
  await client.end();
}
