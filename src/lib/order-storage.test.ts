import { describe, expect, it } from "vitest";
import { decodeStoredOrder } from "./order-storage";

describe("revision-aware device orders", () => {
  it("ignores malformed storage", () => expect(decodeStoredOrder("not json", 1)).toEqual({ lines: [], stale: [] }));
});
