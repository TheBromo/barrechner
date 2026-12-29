import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { currentUser } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/rate-limit";
import { POST } from "./route";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({ currentUser: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({ enforceRateLimit: vi.fn() }));

// Read when the module is loaded.
vi.hoisted(() => { process.env.NEXT_PUBLIC_POSTHOG_KEY = "phc_test"; });

const posthog = vi.fn();
const send = (host: string, body: unknown) => POST(new NextRequest(`https://${host}/api/feedback`, { method: "POST", headers: { host }, body: JSON.stringify(body) }));
const stored = () => JSON.parse(posthog.mock.calls[0][1].body);

describe("feedback", () => {
  beforeEach(() => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubGlobal("fetch", posthog.mockReset().mockResolvedValue(new Response("{}")));
    vi.mocked(currentUser).mockReset().mockResolvedValue(null);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("names only the bar if it comes from a calculator", async () => {
    expect((await send("sonnenrain.barrechner.ch", { message: "  Mehr Farben " })).status).toBe(200);
    expect(stored()).toMatchObject({ event: "feedback_sent", properties: { area: "calculator", bar: "sonnenrain", message: "Mehr Farben" } });
    expect(stored().properties).not.toHaveProperty("owner_email");
  });

  it("names a signed-in owner, so that the operator can reply", async () => {
    vi.mocked(currentUser).mockResolvedValue({ id: "1", email: "owner@example.com" });
    expect((await send("barrechner.ch", { message: "Danke" })).status).toBe(200);
    expect(stored().properties).toMatchObject({ area: "admin", owner_email: "owner@example.com" });
  });

  it("refuses visitors without an account on the platform", async () => {
    expect((await send("barrechner.ch", { message: "Spam" })).status).toBe(401);
    expect(posthog).not.toHaveBeenCalled();
  });

  it("refuses empty and overlong text and too many messages", async () => {
    for (const body of [null, {}, { message: " " }, { message: 5 }, { message: "x".repeat(2001) }]) {
      expect((await send("bar.barrechner.ch", body)).status).toBe(400);
    }
    vi.mocked(enforceRateLimit).mockRejectedValueOnce(new Error("Zu viele Versuche."));
    const response = await send("bar.barrechner.ch", { message: "Hallo" });
    expect([response.status, await response.json()]).toEqual([400, { error: "Zu viele Versuche." }]);
    expect(posthog).not.toHaveBeenCalled();
  });

  it("does not claim success if PostHog refuses it, and hides the details", async () => {
    posthog.mockResolvedValue(new Response("secret detail", { status: 500 }));
    const response = await send("bar.barrechner.ch", { message: "Hallo" });
    expect(response.status).toBe(400);
    expect(JSON.stringify(await response.json())).not.toContain("secret");
  });
});
