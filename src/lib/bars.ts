import "server-only";
import { query, transaction, type Query } from "@/lib/db";
import { randomBytes } from "crypto";
import { emptyConfig } from "@/lib/seed";
import type { BarConfig, BarSummary } from "@/lib/types";

export const MAX_ACTIVE_BARS = 5;
const REDIRECT_DAYS = 30;
const ARCHIVE_DAYS = 30;
/** Matches the random placeholder address that a bar has until its owner names it. */
const UNNAMED_SLUG_PATTERN = "^neu-[0-9a-f]{12}$";
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Serialises changes that count an owner's bars, so two requests cannot both take the last place. */
async function lockOwner(run: Query, ownerId: string) {
  await run("select 1 from users where id = $1 for update", [ownerId]);
}

async function activeBars(run: Query, ownerId: string): Promise<number> {
  const [row] = await run<{ count: number }>("select count(*)::int as count from bars where owner_id = $1 and status = 'active'", [ownerId]);
  return row.count;
}

async function assertSlugFree(run: Query, slug: string, ownBarId: string) {
  const reserved = await run(
    "select 1 from slug_redirects where old_slug = $1 and expires_at > now() and bar_id is distinct from $2",
    [slug, ownBarId],
  );
  if (reserved.length) throw new Error("Diese Adresse ist vorübergehend reserviert.");
}

/**
 * Lists the bars of an owner, oldest first.
 *
 * Bars that were never named are left out. They come from a setup that was not finished, and
 * {@link startBar} uses them again.
 */
export async function listBars(ownerId: string): Promise<BarSummary[]> {
  const rows = await query<{ id: string; slug: string; label: string; status: BarSummary["status"]; archived_at: Date | null; updated_at: Date; version: number | null }>(
    `select bars.id, slug, label, status, archived_at, updated_at, version
     from bars left join bar_revisions on bar_revisions.id = bars.current_revision_id
     where owner_id = $1 and slug !~ $2 order by bars.created_at`,
    [ownerId, UNNAMED_SLUG_PATTERN],
  );
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    label: row.label,
    status: row.status,
    archivedAt: row.archived_at?.toISOString() ?? null,
    publishedRevision: row.version,
    updatedAt: row.updated_at.toISOString(),
  }));
}

export type BarListing = { id: string; slug: string; label: string; status: BarSummary["status"]; published: boolean; created_at: Date };

/** All named bars of all owners, or only the one with `barId`, without anything about the owner. */
export function barListings(barId: string | null = null): Promise<BarListing[]> {
  return query<BarListing>(
    `select id, slug, label, status, current_revision_id is not null as published, created_at
     from bars where slug !~ $1 and ($2::uuid is null or id = $2) order by created_at`,
    [UNNAMED_SLUG_PATTERN, barId],
  );
}

export async function findOwnedBar(ownerId: string, barId: string) {
  if (!UUID.test(barId)) return null;
  const [row] = await query<{ slug: string; status: BarSummary["status"]; config: BarConfig; published: BarConfig | null }>(
    `select slug, status, bar_drafts.config, bar_revisions.config as published
     from bars join bar_drafts on bar_drafts.bar_id = bars.id
     left join bar_revisions on bar_revisions.id = bars.current_revision_id
     where bars.id = $1 and owner_id = $2`,
    [barId, ownerId],
  );
  return row ?? null;
}

export async function assertOwnsBar(ownerId: string, barId: string) {
  const rows = UUID.test(barId) ? await query("select 1 from bars where id = $1 and owner_id = $2", [barId, ownerId]) : [];
  if (!rows.length) throw new Error("Bar nicht gefunden.");
}

export type PublicBarResult =
  | { kind: "published"; slug: string; config: BarConfig }
  | { kind: "redirect"; slug: string }
  | { kind: "unpublished" }
  | { kind: "archived" }
  | { kind: "missing" };

/**
 * A failed lookup rejects instead of returning "missing": that page answers 200, and the service
 * worker would replace a team's working offline calculator with it.
 */
export async function findPublicBar(slug: string): Promise<PublicBarResult> {
  const [bar] = await query<{ status: string; config: BarConfig | null; version: number | null }>(
    `select status, config, version
     from bars left join bar_revisions on bar_revisions.id = bars.current_revision_id
     where slug = $1`,
    [slug],
  );
  if (bar) {
    if (bar.status === "archived") return { kind: "archived" };
    if (!bar.config || bar.version === null) return { kind: "unpublished" };
    return { kind: "published", slug, config: { ...bar.config, revision: bar.version } };
  }
  const [target] = await query<{ slug: string }>(
    `select slug from slug_redirects join bars on bars.id = bar_id
     where old_slug = $1 and expires_at > now() and status = 'active'`,
    [slug],
  );
  return target ? { kind: "redirect", slug: target.slug } : { kind: "missing" };
}

/** An earlier published version of an active bar, or `null` if it does not exist. */
export async function findRevision(slug: string, version: number): Promise<BarConfig | null> {
  const [row] = await query<{ config: BarConfig }>(
    "select config from bar_revisions join bars on bars.id = bar_id where slug = $1 and version = $2 and status = 'active'",
    [slug, version],
  );
  return row?.config ?? null;
}

export async function isSlugAvailable(slug: string): Promise<boolean> {
  const rows = await query(
    "select 1 from bars where slug = $1 union all select 1 from slug_redirects where old_slug = $1 and expires_at > now()",
    [slug],
  );
  return rows.length === 0;
}

/**
 * Suggests a free address that is similar to a taken one.
 *
 * @returns The taken address with a short ending such as `-bar`, or `null` if all endings are taken too.
 */
export async function suggestSlug(taken: string): Promise<string | null> {
  const base = taken.slice(0, 27).replace(/-+$/, "");
  for (const suffix of ["bar", "fest", String(new Date().getFullYear()), "2", "3"]) {
    const slug = `${base}-${suffix}`;
    if (await isSlugAvailable(slug)) return slug;
  }
  return null;
}

/**
 * Starts the setup of a new bar.
 *
 * The bar gets a placeholder address, so that a menu can be imported before the owner has chosen a
 * name. If the owner has an unnamed bar from an earlier setup, that bar is used again. Repeated
 * attempts therefore do not use up the limit.
 *
 * @returns The ID of the bar.
 * @throws If the owner already has {@link MAX_ACTIVE_BARS} active bars.
 */
export function startBar(ownerId: string): Promise<string> {
  return transaction(async (run) => {
    await lockOwner(run, ownerId);
    const [unnamed] = await run<{ id: string }>(
      "select id from bars where owner_id = $1 and status = 'active' and current_revision_id is null and slug ~ $2 limit 1",
      [ownerId, UNNAMED_SLUG_PATTERN],
    );
    if (unnamed) return unnamed.id;
    if (await activeBars(run, ownerId) >= MAX_ACTIVE_BARS) throw new Error("Maximal fünf aktive Bars sind erlaubt.");
    const config = emptyConfig("Neue Bar");
    const [{ id }] = await run<{ id: string }>("insert into bars(owner_id, slug, label) values($1, $2, $3) returning id", [ownerId, `neu-${randomBytes(6).toString("hex")}`, config.displayName]);
    await run("insert into bar_drafts(bar_id, config) values($1, $2)", [id, JSON.stringify(config)]);
    return id;
  });
}

async function writeDraft(run: Query, barId: string, config: BarConfig) {
  await run("update bar_drafts set config = $2, updated_at = now() where bar_id = $1", [barId, JSON.stringify(config)]);
  await run("update bars set label = $2, updated_at = now() where id = $1", [barId, config.displayName]);
}

/** Only images uploaded for this bar may be shown, so a public calculator never loads third-party content. */
async function assertUploadedImages(run: Query, barId: string, urls: string[]) {
  const unique = [...new Set(urls)];
  if (!unique.length) return;
  const known = await run("select 1 from assets where bar_id = $1 and public_url = any($2::text[])", [barId, unique]);
  if (known.length !== unique.length) throw new Error("Bilder müssen über den Barrechner hochgeladen werden.");
}

export async function saveDraft(ownerId: string, barId: string, config: BarConfig, imageUrls: string[]) {
  await assertOwnsBar(ownerId, barId);
  await transaction(async (run) => {
    await assertUploadedImages(run, barId, imageUrls);
    await writeDraft(run, barId, config);
  });
}

export async function publishBar(ownerId: string, barId: string): Promise<number> {
  await assertOwnsBar(ownerId, barId);
  return transaction(async (run) => {
    const [bar] = await run<{ config: BarConfig }>(
      `select config from bars join bar_drafts on bar_id = bars.id
       where bars.id = $1 and status = 'active' for update of bars`,
      [barId],
    );
    if (!bar) throw new Error("Archivierte Bars können nicht veröffentlicht werden.");
    const [{ version }] = await run<{ version: number }>("select coalesce(max(version), 0) + 1 as version from bar_revisions where bar_id = $1", [barId]);
    const config: BarConfig = { ...bar.config, revision: version, updatedAt: new Date().toISOString() };
    const [{ id }] = await run<{ id: string }>("insert into bar_revisions(bar_id, version, config) values($1, $2, $3) returning id", [barId, version, JSON.stringify(config)]);
    await run("update bars set current_revision_id = $2 where id = $1", [barId, id]);
    await writeDraft(run, barId, config);
    return version;
  });
}

export async function discardDraft(ownerId: string, barId: string) {
  await assertOwnsBar(ownerId, barId);
  await transaction(async (run) => {
    const [published] = await run<{ config: BarConfig }>(
      "select config from bars join bar_revisions on bar_revisions.id = current_revision_id where bars.id = $1",
      [barId],
    );
    if (!published) throw new Error("Noch keine veröffentlichte Version vorhanden.");
    await writeDraft(run, barId, published.config);
  });
}

/**
 * Changes the address of an active bar.
 *
 * If the bar has been published, the old address redirects to the new one for {@link REDIRECT_DAYS} days.
 */
async function changeSlug(run: Query, barId: string, slug: string) {
  const [bar] = await run<{ slug: string; published: boolean }>(
    "select slug, current_revision_id is not null as published from bars where id = $1 and status = 'active' for update",
    [barId],
  );
  if (!bar) throw new Error("Archivierte Bars können nicht umbenannt werden.");
  if (bar.slug === slug) return;
  // A bar may return to one of its own previous addresses.
  await assertSlugFree(run, slug, barId);
  await run("delete from slug_redirects where old_slug = $1", [slug]);
  // Nobody knows the address of a bar that was never published, so it needs no redirect.
  if (bar.published) {
    await run(
      `insert into slug_redirects(old_slug, bar_id, expires_at) values($1, $2, now() + make_interval(days => $3))
       on conflict (old_slug) do update set bar_id = excluded.bar_id, expires_at = excluded.expires_at`,
      [bar.slug, barId, REDIRECT_DAYS],
    );
  }
  await run("update bars set slug = $2, updated_at = now() where id = $1", [barId, slug]);
}

/**
 * Changes the address of a bar. The displayed name stays the same.
 *
 * If the bar has been published, the old address redirects to the new one for 30 days.
 *
 * @throws If the owner does not own the bar, the bar is archived or the address is taken.
 */
export async function renameBar(ownerId: string, barId: string, slug: string) {
  await assertOwnsBar(ownerId, barId);
  await transaction((run) => changeSlug(run, barId, slug));
}

/**
 * Sets the displayed name and the address of a bar in one step.
 *
 * The setup uses this. To change only the address later, use {@link renameBar}.
 *
 * @throws If the owner does not own the bar, the bar is archived or the address is taken.
 */
export async function nameBar(ownerId: string, barId: string, name: string, slug: string) {
  await assertOwnsBar(ownerId, barId);
  await transaction(async (run) => {
    await changeSlug(run, barId, slug);
    const [{ config }] = await run<{ config: BarConfig }>("select config from bar_drafts where bar_id = $1", [barId]);
    await writeDraft(run, barId, { ...config, displayName: name });
  });
}

export async function archiveBar(ownerId: string, barId: string) {
  await assertOwnsBar(ownerId, barId);
  await query("update bars set status = 'archived', archived_at = now(), updated_at = now() where id = $1 and status = 'active'", [barId]);
}

/**
 * Makes an archived bar active again.
 *
 * Unnamed bars from unfinished setups are deleted first, so that they do not count towards the limit.
 *
 * @throws If the owner does not own the bar or already has {@link MAX_ACTIVE_BARS} active bars.
 */
export async function restoreBar(ownerId: string, barId: string) {
  await assertOwnsBar(ownerId, barId);
  await transaction(async (run) => {
    await lockOwner(run, ownerId);
    await run("delete from bars where owner_id = $1 and current_revision_id is null and slug ~ $2", [ownerId, UNNAMED_SLUG_PATTERN]);
    if (await activeBars(run, ownerId) >= MAX_ACTIVE_BARS) throw new Error("Für die Wiederherstellung muss ein Platz frei sein.");
    await run("update bars set status = 'active', archived_at = null, updated_at = now() where id = $1 and status = 'archived'", [barId]);
  });
}

/** Image URLs of bars whose archive period is over. Delete the files before the rows. */
export async function expiredBarImages(): Promise<string[]> {
  const rows = await query<{ public_url: string }>(
    "select public_url from assets join bars on bars.id = bar_id where status = 'archived' and archived_at <= now() - make_interval(days => $1)",
    [ARCHIVE_DAYS],
  );
  return rows.map((row) => row.public_url);
}

export async function purgeExpiredData() {
  await query("delete from bars where status = 'archived' and archived_at <= now() - make_interval(days => $1)", [ARCHIVE_DAYS]);
  await query("delete from slug_redirects where expires_at <= now()");
  await query("delete from sessions where expires_at <= now()");
  await query("delete from password_resets where expires_at <= now()");
  await query("delete from rate_limits where window_started_at <= now() - interval '1 day'");
}
