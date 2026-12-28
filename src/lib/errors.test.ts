import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { BlobError } from "@vercel/blob";
import { DatabaseError } from "./db";
import { GENERIC_ERROR, userMessage } from "./errors";

describe("user-facing error messages", () => {
  it("shows messages thrown by our own code", () => {
    expect(userMessage(new Error("Bitte gib deiner Bar einen Namen."))).toBe("Bitte gib deiner Bar einen Namen.");
  });

  it("hides database, storage, network and programming errors", () => {
    expect(userMessage(new DatabaseError(new Error("Connection terminated unexpectedly")))).toBe(GENERIC_ERROR);
    expect(userMessage(new BlobError("No token found"))).toBe(GENERIC_ERROR);
    expect(userMessage(Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" }))).toBe(GENERIC_ERROR);
    expect(userMessage(new TypeError("Cannot read properties of undefined"))).toBe(GENERIC_ERROR);
    expect(userMessage("boom", "Fallback")).toBe("Fallback");
  });

  it("explains slug conflicts", () => {
    const conflict = Object.assign(new Error("duplicate key value"), { code: "23505", constraint: "bars_slug_key" });
    expect(userMessage(new DatabaseError(conflict))).toBe("Diese Adresse ist bereits vergeben.");
  });
});
