// One-off move from Supabase. Delete this file and its call in migrate.mjs once production has moved.
import { randomUUID } from "node:crypto";
import { put } from "@vercel/blob";
import pg from "pg";

export function supabaseConnectionString(env) {
  return env.SUPABASE_DB_URL || env.supabase_POSTGRES_URL_NON_POOLING || env.supabase_POSTGRES_URL;
}

/** Going live with an empty database would look like every bar was deleted. */
export function assertSupabaseReachable(env) {
  if (supabaseConnectionString(env)) return;
  const names = Object.keys(env).filter((name) => /supabase/i.test(name));
  // Variables of a disconnected or production-only integration are invisible to this build.
  if (env.VERCEL && !names.length) throw new Error("Die Supabase-Daten wurden noch nicht übernommen, und dieser Build sieht keine Supabase-Variablen. Setze SUPABASE_DB_URL für diese Umgebung");
  if (names.length) throw new Error(`Supabase ist verbunden (${names[0]}), aber SUPABASE_DB_URL fehlt für die Datenübernahme`);
}

async function readSource(connectionString) {
  const url = new URL(connectionString);
  // Supabase signs its database certificates with its own CA, which Node does not know.
  url.searchParams.delete("sslmode");
  const local = ["localhost", "127.0.0.1"].includes(url.hostname);
  const source = new pg.Client({ connectionString: url.href, ssl: local ? false : { rejectUnauthorized: false } });
  await source.connect();
  try {
    await source.query("begin isolation level repeatable read read only");
    const read = async (sql) => (await source.query(sql)).rows;
    return {
      users: await read("select id, lower(email) as email, encrypted_password as password_hash, created_at from auth.users where email is not null and coalesce(encrypted_password, '') <> ''"),
      bars: await read("select id, owner_id, slug::text as slug, label, status, archived_at, current_revision_id, created_at, updated_at from public.bars"),
      drafts: await read("select bar_id, config, updated_at from public.bar_drafts"),
      revisions: await read("select id, bar_id, version, config, created_at from public.bar_revisions"),
      redirects: await read("select old_slug::text as old_slug, bar_id, expires_at, created_at from public.slug_redirects where expires_at > now()"),
      assets: await read("select id, bar_id, public_url, kind, created_at from public.assets"),
    };
  } finally {
    await source.end();
  }
}

async function copyImage(asset) {
  const response = await fetch(asset.public_url);
  if (!response.ok) throw new Error(`Bild ${asset.id} antwortet mit ${response.status}`);
  const { url } = await put(`assets/${asset.bar_id}/${randomUUID()}.webp`, Buffer.from(await response.arrayBuffer()), {
    access: "public",
    contentType: "image/webp",
    cacheControlMaxAge: 365 * 24 * 60 * 60,
  });
  return url;
}

/** Rewrites image addresses; everything else in the configuration stays as it is. */
function withNewImages(config, urls) {
  const move = (url) => urls.get(url) ?? url;
  return JSON.stringify({
    ...config,
    logoUrl: move(config.logoUrl),
    categories: config.categories.map((category) => ({ ...category, image: move(category.image) })),
  });
}

export async function importFromSupabase(target, connectionString) {
  const source = await readSource(connectionString);
  const owners = new Set(source.users.map((user) => user.id));
  const orphan = source.bars.find((bar) => !owners.has(bar.owner_id));
  if (orphan) throw new Error(`Bar ${orphan.slug} gehört zu einem Konto ohne Passwort`);

  // Images no configuration shows any more are left behind.
  const used = JSON.stringify([source.drafts, source.revisions]);
  const assets = source.assets.filter((asset) => used.includes(asset.public_url));
  const urls = new Map();
  for (const asset of assets) urls.set(asset.public_url, await copyImage(asset));

  const insert = async (table, columns, rows) => {
    const places = columns.map((_, index) => `$${index + 1}`).join(", ");
    for (const row of rows) await target.query(`insert into ${table}(${columns.join(", ")}) values(${places})`, columns.map((column) => row[column]));
  };
  await insert("users", ["id", "email", "password_hash", "created_at"], source.users);
  await insert("bars", ["id", "owner_id", "slug", "label", "status", "archived_at", "created_at", "updated_at"], source.bars);
  await insert("bar_drafts", ["bar_id", "config", "updated_at"], source.drafts.map((row) => ({ ...row, config: withNewImages(row.config, urls) })));
  await insert("bar_revisions", ["id", "bar_id", "version", "config", "created_at"], source.revisions.map((row) => ({ ...row, config: withNewImages(row.config, urls) })));
  for (const bar of source.bars) await target.query("update bars set current_revision_id = $2 where id = $1", [bar.id, bar.current_revision_id]);
  await insert("slug_redirects", ["old_slug", "bar_id", "expires_at", "created_at"], source.redirects);
  await insert("assets", ["id", "bar_id", "public_url", "kind", "created_at"], assets.map((row) => ({ ...row, public_url: urls.get(row.public_url) })));
  console.log(`Imported ${source.users.length} accounts, ${source.bars.length} bars and ${assets.length} images from Supabase`);
}
