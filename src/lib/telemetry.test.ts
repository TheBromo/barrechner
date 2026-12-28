import { SpanStatusCode } from "@opentelemetry/api";
import type { ReadableSpan } from "@opentelemetry/sdk-trace-base";
import { afterEach, describe, expect, it, vi } from "vitest";
import { areaOf, cleanMessage, cleanProperties, cleanUrl } from "./telemetry";
import { cleanSpan } from "./tracing";

const ID = "0b9c1f7e-1c5d-4a55-9d0e-2f6f0a4d7c11";

describe("telemetry", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

  it("never sends the token of a password link", () => {
    expect(cleanUrl("https://barrechner.ch/passwort-neu?token=secret#x")).toBe("https://barrechner.ch/passwort-neu");
    expect(cleanUrl("/passwort-neu?token=secret")).toBe("/passwort-neu");
    expect(cleanMessage("Failed https://barrechner.ch/passwort-neu?token=secret now")).not.toContain("secret");
  });

  it("keeps the setup step and groups the pages of all bars", () => {
    expect(cleanUrl("https://barrechner.ch/?schritt=name&token=secret")).toBe("https://barrechner.ch/?schritt=name");
    expect(cleanUrl(`https://barrechner.ch/dashboard/bars/${ID}/teilen`)).toBe("https://barrechner.ch/dashboard/bars/[id]/teilen");
  });

  it("cleans event properties and error messages", () => {
    const frames = [{ filename: "https://barrechner.ch/_next/static/a.js" }];
    expect(cleanProperties({
      $current_url: "https://barrechner.ch/passwort-neu?token=secret",
      $pathname: `/dashboard/bars/${ID}`,
      count: 2,
      $exception_list: [{ type: "Error", value: "No mail to anna@example.ch", stacktrace: { frames } }],
    })).toEqual({
      $current_url: "https://barrechner.ch/passwort-neu",
      $pathname: "/dashboard/bars/[id]",
      count: 2,
      $exception_list: [{ type: "Error", value: "No mail to [email]", stacktrace: { frames } }],
    });
  });

  it("removes private data from traces", () => {
    const span = cleanSpan({
      name: "GET /passwort-neu?token=secret",
      attributes: { "http.target": "/passwort-neu?token=secret", "http.url": `https://x.blob.vercel-storage.com/imports/${ID}.jpg?sig=secret`, "http.user_agent": "Safari", "http.status_code": 200, "db.query.text": "select * from users where email = $1" },
      events: [{ name: "exception", attributes: { "exception.message": "secret" } }],
      status: { code: SpanStatusCode.ERROR, message: "secret" },
    } as unknown as ReadableSpan);
    expect(span.name).toBe("GET /passwort-neu");
    expect(span.attributes).toEqual({ "http.target": "/passwort-neu", "http.url": "https://x.blob.vercel-storage.com", "http.status_code": 200, "db.query.text": "select * from users where email = $1" });
    expect(span.events).toEqual([]);
    expect(span.status).toEqual({ code: SpanStatusCode.ERROR });
  });

  it("tells the calculator, the admin area and the website apart", () => {
    expect(areaOf("mondbar.barrechner.ch", "/")).toBe("calculator");
    expect(areaOf("barrechner.ch", "/dashboard/bars")).toBe("admin");
    expect(areaOf("barrechner.ch", "/", "?schritt=konto")).toBe("admin");
    expect(areaOf("barrechner.ch", "/")).toBe("website");
  });

  it("sends data only from production and only with a key", async () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
    const { browserTelemetryEnabled, serverTelemetryEnabled } = await import("./telemetry");
    expect(browserTelemetryEnabled("mondbar.barrechner.ch")).toBe(true);
    expect(browserTelemetryEnabled("barrechner.ch")).toBe(true);
    expect(browserTelemetryEnabled("notbarrechner.ch")).toBe(false);
    expect(browserTelemetryEnabled("barrechner-git-x.vercel.app")).toBe(false);
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(serverTelemetryEnabled()).toBe(false);
    vi.stubEnv("VERCEL_ENV", "production");
    expect(serverTelemetryEnabled()).toBe(true);
  });
});
