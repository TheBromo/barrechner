import "server-only";
import { randomUUID } from "crypto";
import { del, head, issueSignedToken, presignUrl, put } from "@vercel/blob";
import { query } from "@/lib/db";
import { unreferencedAssets, type AssetRow, type BarConfigs } from "@/lib/assets";
import { MAX_IMPORT_BYTES, extensionForImportMime, type ImportMimeType } from "@/lib/bar-import";

const UPLOAD_URL_MINUTES = 10;

export async function deleteFiles(urlsOrPathnames: string[]) {
  for (let index = 0; index < urlsOrPathnames.length; index += 500) {
    await del(urlsOrPathnames.slice(index, index + 500));
  }
}

export async function ownerFiles(ownerId: string): Promise<string[]> {
  const rows = await query<{ file: string }>(
    `select public_url as file from assets join bars on bars.id = bar_id where owner_id = $1
     union all select pathname from bar_import_uploads join bars on bars.id = bar_id where owner_id = $1`,
    [ownerId],
  );
  return rows.map((row) => row.file);
}

export async function storeBarImage(barId: string, kind: "logo" | "category", image: Buffer): Promise<string> {
  const { url } = await put(`assets/${barId}/${randomUUID()}.webp`, image, {
    access: "public",
    contentType: "image/webp",
    cacheControlMaxAge: 365 * 24 * 60 * 60,
  });
  try {
    await query("insert into assets(bar_id, public_url, kind) values($1, $2, $3)", [barId, url, kind]);
  } catch (error) {
    await del(url).catch(() => {});
    throw error;
  }
  return url;
}

/** Lets the browser upload one menu file directly, because Vercel limits request bodies to 4.5 MB. */
export async function prepareImport(barId: string, mimeType: ImportMimeType, size: number) {
  const id = randomUUID();
  const pathname = `imports/${barId}/${id}.${extensionForImportMime(mimeType)}`;
  const limits = {
    pathname,
    allowedContentTypes: [mimeType],
    maximumSizeInBytes: Math.min(size, MAX_IMPORT_BYTES),
    validUntil: Date.now() + UPLOAD_URL_MINUTES * 60_000,
  };
  await query("insert into bar_import_uploads(id, bar_id, pathname, mime_type, byte_size) values($1, $2, $3, $4, $5)", [id, barId, pathname, mimeType, size]);
  const token = await issueSignedToken({ ...limits, operations: ["put"] });
  const { presignedUrl } = await presignUrl(token, { ...limits, operation: "put", access: "public" });
  return { importId: id, uploadUrl: presignedUrl };
}

/**
 * Takes pending uploads exactly once. The rows stay until the cleanup, because their upload URLs are still valid.
 *
 * @returns The uploads in the order of `importIds`. Uploads that are unknown or already taken are missing.
 */
export async function claimImports(barId: string, importIds: string[]) {
  const rows = await query<{ id: string; pathname: string; mime_type: string; byte_size: number }>(
    "update bar_import_uploads set status = 'processing' where id = any($1::uuid[]) and bar_id = $2 and status = 'pending' returning id, pathname, mime_type, byte_size",
    [importIds, barId],
  );
  return rows.sort((a, b) => importIds.indexOf(a.id) - importIds.indexOf(b.id));
}

export async function readFile(pathname: string): Promise<{ url: string; bytes: Uint8Array }> {
  const { url, size } = await head(pathname);
  if (size > MAX_IMPORT_BYTES) throw new Error("Die Datei ist grösser als 10 MB.");
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error("Die hochgeladene Datei konnte nicht gelesen werden.");
  return { url, bytes: new Uint8Array(await response.arrayBuffer()) };
}

/** Deletes menu files that were never processed, or uploaded again after processing. */
export async function removeStaleImports(): Promise<number> {
  const rows = await query<{ id: string; pathname: string }>("select id, pathname from bar_import_uploads where created_at <= now() - interval '1 hour'");
  await deleteFiles(rows.map((row) => row.pathname));
  await query("delete from bar_import_uploads where id = any($1::uuid[])", [rows.map((row) => row.id)]);
  return rows.length;
}

/** Deletes images that neither the draft nor the published version of their bar uses any more. */
export async function removeOrphanedAssets(): Promise<number> {
  // A day of slack keeps images uploaded into an unsaved draft until the owner saves.
  const assets = await query<AssetRow>("select id, bar_id, public_url from assets where created_at <= now() - interval '1 day' order by created_at limit 500");
  if (!assets.length) return 0;
  const barIds = [...new Set(assets.map((asset) => asset.bar_id))];
  const configs = await query<BarConfigs>(
    `select bar_id, config from bar_drafts where bar_id = any($1::uuid[])
     union all select bar_id, config from bar_revisions where id in (select current_revision_id from bars where id = any($1::uuid[]))`,
    [barIds],
  );
  const orphaned = unreferencedAssets(assets, configs);
  await deleteFiles(orphaned.map((asset) => asset.public_url));
  await query("delete from assets where id = any($1::uuid[])", [orphaned.map((asset) => asset.id)]);
  return orphaned.length;
}
