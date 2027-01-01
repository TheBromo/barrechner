import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", async () => (await import("../../test/database")).testDatabase());

import { query } from "./db";
import { claimImports } from "./storage";

const BAR = "00000000-0000-4000-8000-000000000001";
const OTHER_BAR = "00000000-0000-4000-8000-000000000002";
const upload = (number: number) => `00000000-0000-4000-9000-00000000000${number}`;

describe("menu uploads", () => {
  it("takes the files of a menu once and in page order, and never those of another bar", async () => {
    const [{ id: owner }] = await query<{ id: string }>("insert into users(email, password_hash) values('a@b.ch', 'x') returning id");
    for (const [bar, slug] of [[BAR, "eins"], [OTHER_BAR, "zwei"]]) await query("insert into bars(id, owner_id, slug, label) values($1, $2, $3, $3)", [bar, owner, slug]);
    for (const [number, bar] of [[1, BAR], [2, BAR], [3, BAR], [4, OTHER_BAR]] as const) {
      await query("insert into bar_import_uploads(id, bar_id, pathname, mime_type, byte_size) values($1, $2, $3, 'image/jpeg', 1)", [upload(number), bar, `${number}.jpg`]);
    }
    const claim = async (...numbers: number[]) => (await claimImports(BAR, numbers.map(upload))).map((file) => file.pathname);

    expect(await claim(3, 1, 4)).toEqual(["3.jpg", "1.jpg"]);
    expect(await claim(1, 2)).toEqual(["2.jpg"]);
  });
});
