import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ServiceError } from "./errors";
import { logError } from "./log";
import { reportServerError } from "./report";

vi.mock("server-only", () => ({}));
vi.mock("./report", () => ({ reportServerError: vi.fn() }));

beforeEach(() => { vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => vi.clearAllMocks());

it("reports outages and bugs, but not messages for the user", () => {
  logError("auth.delete_account", new Error("Das Passwort ist falsch."));
  expect(reportServerError).not.toHaveBeenCalled();
  logError("mistral.request", new ServiceError("503"), { path: "/ocr" });
  logError("bar.publish", new TypeError("x is undefined"));
  expect(reportServerError).toHaveBeenCalledTimes(2);
  expect(reportServerError).toHaveBeenCalledWith(expect.any(ServiceError), { action: "mistral.request", path: "/ocr" });
  expect(console.error).toHaveBeenCalledTimes(3);
});
