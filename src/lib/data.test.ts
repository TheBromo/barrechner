import { beforeEach, describe, expect, it, vi } from "vitest";

type Result = { data: unknown; error: { message: string } | null };
const results: Record<string, Result> = {};

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ notFound: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        gt: () => query,
        maybeSingle: async () => results[table],
        single: async () => results[table],
      };
      return query;
    },
  }),
}));

import { getPublicBar } from "./data";

const bar = { id: "1", slug: "sommerbar", status: "active", archived_at: null, current_revision_id: "r1" };
const outage: Result = { data: null, error: { message: "fetch failed" } };

describe("public bar lookup", () => {
  beforeEach(() => {
    results.bars = { data: bar, error: null };
    results.slug_redirects = { data: null, error: null };
    results.bar_revisions = { data: { config: { displayName: "Sommerbar" }, version: 3 }, error: null };
  });

  it("returns the published calculator", async () => {
    expect(await getPublicBar("sommerbar")).toEqual({ kind: "published", slug: "sommerbar", config: { displayName: "Sommerbar", revision: 3 } });
  });

  it("reports an unknown address as missing", async () => {
    results.bars = { data: null, error: null };
    expect(await getPublicBar("sommerbar")).toEqual({ kind: "missing" });
  });

  it.each(["bars", "slug_redirects", "bar_revisions"])("fails instead of hiding a database error in %s", async (table) => {
    if (table === "slug_redirects") results.bars = { data: null, error: null };
    results[table] = outage;
    await expect(getPublicBar("sommerbar")).rejects.toThrow("fetch failed");
  });
});
