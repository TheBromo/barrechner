import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", async (original) => {
  const { DatabaseError } = await original<typeof import("./db")>();
  const { testDatabase } = await import("../../test/database");
  return { ...await testDatabase(), DatabaseError };
});

import { query } from "./db";
import { archiveBar, barListings, discardDraft, expiredBarImages, findOwnedBar, findPublicBar, isSlugAvailable, listBars, nameBar, publishBar, purgeExpiredData, renameBar, restoreBar, saveDraft, startBar, suggestSlug } from "./bars";
import { starterConfig } from "./seed";
import { userMessage } from "./errors";
import type { BarConfig } from "./types";

const newOwner = async (email: string) => (await query<{ id: string }>("insert into users(email, password_hash) values($1, 'x') returning id", [email]))[0].id;
const createBar = async (ownerId: string, slug: string, config: BarConfig) => {
  const barId = await startBar(ownerId);
  await nameBar(ownerId, barId, config.displayName, slug);
  await saveDraft(ownerId, barId, config, []);
  return barId;
};
let owner = "";
let stranger = "";

describe("bars", () => {
  beforeAll(async () => {
    owner = await newOwner("owner@example.ch");
    stranger = await newOwner("stranger@example.ch");
  });

  it("lists named bars for the operator without their owners", async () => {
    const lister = await newOwner("lister@example.ch");
    const barId = await startBar(lister);
    expect(await barListings(barId)).toEqual([]);
    await nameBar(lister, barId, "Trottirennen Bar", "trotti");
    expect(await barListings(barId)).toEqual([{ id: barId, slug: "trotti", label: "Trottirennen Bar", status: "active", published: false, created_at: expect.any(Date) }]);
    expect((await barListings()).map((bar) => bar.slug)).toContain("trotti");
  });

  it("goes live only when published, and keeps later drafts private", async () => {
    const barId = await createBar(owner, "sommerbar", starterConfig("Sommerbar"));
    expect(await findPublicBar("sommerbar")).toEqual({ kind: "unpublished" });
    expect(await publishBar(owner, barId)).toBe(1);
    await saveDraft(owner, barId, starterConfig("Winterbar"), []);
    expect(await findPublicBar("sommerbar")).toMatchObject({ kind: "published", config: { displayName: "Sommerbar", revision: 1 } });
    expect(await publishBar(owner, barId)).toBe(2);
    expect(await findPublicBar("sommerbar")).toMatchObject({ config: { displayName: "Winterbar", revision: 2 } });

    await saveDraft(owner, barId, starterConfig("Verworfen"), []);
    await discardDraft(owner, barId);
    expect(await findOwnedBar(owner, barId)).toMatchObject({ config: { displayName: "Winterbar" }, published: { displayName: "Winterbar", revision: 2 } });
    expect(await listBars(owner)).toMatchObject([{ label: "Winterbar", publishedRevision: 2 }]);
  });

  it("does not let anyone else read or change a bar", async () => {
    const barId = await createBar(owner, "privatbar", starterConfig("Privat"));
    expect(await findOwnedBar(stranger, barId)).toBeNull();
    expect(await findOwnedBar(owner, "not-a-uuid")).toBeNull();
    const attempts = [
      () => saveDraft(stranger, barId, starterConfig("Gekapert"), []),
      () => publishBar(stranger, barId),
      () => discardDraft(stranger, barId),
      () => renameBar(stranger, barId, "gekapert"),
      () => archiveBar(stranger, barId),
      () => restoreBar(stranger, barId),
    ];
    for (const attempt of attempts) await expect(attempt()).rejects.toThrow("Bar nicht gefunden");
    expect(await findOwnedBar(owner, barId)).toMatchObject({ slug: "privatbar", config: { displayName: "Privat" } });
  });

  it("accepts only images uploaded for the same bar", async () => {
    const barId = await createBar(owner, "bildbar", starterConfig("Bild"));
    const otherId = await createBar(stranger, "andere-bar", starterConfig("Andere"));
    await query("insert into assets(bar_id, public_url, kind) values($1, 'https://blob/own', 'logo'), ($2, 'https://blob/other', 'logo')", [barId, otherId]);
    const save = (url: string) => saveDraft(owner, barId, { ...starterConfig("Bild"), logoUrl: url }, [url, url]);
    await expect(save("https://blob/own")).resolves.toBeUndefined();
    await expect(save("https://blob/other")).rejects.toThrow("hochgeladen");
    await expect(save("https://tracker.example/x.png")).rejects.toThrow("hochgeladen");
  });

  it("redirects a renamed bar and reserves its old address", async () => {
    const barId = await createBar(owner, "alte-bar", starterConfig("Alt"));
    await publishBar(owner, barId);
    await renameBar(owner, barId, "neue-bar");
    expect(await findPublicBar("alte-bar")).toEqual({ kind: "redirect", slug: "neue-bar" });
    expect(await isSlugAvailable("alte-bar")).toBe(false);
    await expect(createBar(stranger, "alte-bar", starterConfig("Fremd"))).rejects.toThrow("reserviert");
    await renameBar(owner, barId, "alte-bar");
    expect(await findPublicBar("neue-bar")).toEqual({ kind: "redirect", slug: "alte-bar" });
    const taken = await createBar(stranger, "alte-bar", starterConfig("Fremd")).catch((error) => error);
    expect(userMessage(taken)).toBe("Diese Adresse ist bereits vergeben.");
  });

  it("sets up an unnamed bar once and names it later", async () => {
    const founder = await newOwner("founder@example.ch");
    const barId = await startBar(founder);
    expect(await startBar(founder)).toBe(barId);
    expect(await listBars(founder)).toEqual([]);
    await expect(nameBar(stranger, barId, "Gekapert", "gekapert")).rejects.toThrow("Bar nicht gefunden");
    await nameBar(founder, barId, "Dorffest", "dorffest");
    expect(await listBars(founder)).toMatchObject([{ slug: "dorffest", label: "Dorffest" }]);
    expect(await startBar(founder)).not.toBe(barId);

    // Never live, so the first address is free again at once.
    await nameBar(founder, barId, "Dorffest", "dorffest-aarau");
    expect(await isSlugAvailable("dorffest")).toBe(true);
    expect(await suggestSlug("dorffest-aarau")).toBe("dorffest-aarau-bar");
    await expect(nameBar(founder, barId, "Dorffest", "privatbar")).rejects.toThrow();
  });

  it("limits active bars, frees a place on archiving and deletes after 30 days", async () => {
    const busy = await newOwner("busy@example.ch");
    const ids: string[] = [];
    for (let index = 1; index <= 5; index += 1) ids.push(await createBar(busy, `fest-${index}`, starterConfig("Fest")));
    await expect(createBar(busy, "fest-6", starterConfig("Fest"))).rejects.toThrow("Maximal fünf");
    await archiveBar(busy, ids[0]);
    expect(await findPublicBar("fest-1")).toEqual({ kind: "archived" });
    await createBar(busy, "fest-6", starterConfig("Fest"));
    await expect(restoreBar(busy, ids[0])).rejects.toThrow("Platz frei");
    await archiveBar(busy, ids[1]);
    await startBar(busy);
    await restoreBar(busy, ids[0]); // An abandoned setup does not take the place.
    await archiveBar(busy, ids[0]);

    await query("insert into assets(bar_id, public_url, kind) values($1, 'https://blob/old', 'logo')", [ids[0]]);
    expect(await expiredBarImages()).toEqual([]);
    await query("update bars set archived_at = now() - interval '31 days' where id = $1", [ids[0]]);
    expect(await expiredBarImages()).toEqual(["https://blob/old"]);
    await purgeExpiredData();
    expect(await findPublicBar("fest-1")).toEqual({ kind: "missing" });
  });
});

it("reports a database error instead of a missing bar", async () => {
  await query("alter table slug_redirects rename to broken");
  await expect(findPublicBar("unbekannt")).rejects.toThrow("slug_redirects");
});
