import { describe, expect, it } from "vitest";
import { unreferencedAssets } from "./assets";

describe("orphaned assets", () => {
  it("keeps images used by a draft or published revision of the same bar", () => {
    const assets = [
      { id: "a", bar_id: "bar-1", public_url: "https://x/a" },
      { id: "b", bar_id: "bar-1", public_url: "https://x/b" },
      { id: "c", bar_id: "bar-1", public_url: "https://x/c" },
      { id: "d", bar_id: "bar-2", public_url: "https://x/a" },
    ];
    const configs = [
      { bar_id: "bar-1", config: { logoUrl: "https://x/a", categories: [] } },
      { bar_id: "bar-1", config: { logoUrl: "", categories: [{ image: "https://x/b" }] } },
      { bar_id: "bar-3", config: null },
    ];
    expect(unreferencedAssets(assets, configs).map((asset) => asset.id)).toEqual(["c", "d"]);
  });
});
