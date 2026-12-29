import { afterEach, describe, expect, it, vi } from "vitest";
import type { BarListing } from "./bars";

const posthog = { capture: vi.fn(), flush: vi.fn().mockResolvedValue(undefined) };
vi.mock("server-only", () => ({}));
vi.mock("posthog-node", () => ({ PostHog: class { capture = posthog.capture; flush = posthog.flush; } }));
vi.hoisted(() => { process.env.NEXT_PUBLIC_POSTHOG_KEY = "phc_test"; });

import { reportBars } from "./report";

const bar: BarListing = { id: "1", slug: "sommerbar", label: "Sommerbar", status: "active", published: true, created_at: new Date("2026-06-01T10:00:00Z") };

describe("reportBars", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

  it("sends the name and state of a bar", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    reportBars([bar]);
    expect(posthog.capture).toHaveBeenCalledExactlyOnceWith({
      event: "bar_listed",
      properties: { area: "server", bar_id: "1", bar: "sommerbar", bar_name: "Sommerbar", status: "active", published: true, created_at: "2026-06-01T10:00:00.000Z" },
    });
    expect(posthog.flush).toHaveBeenCalledOnce();
  });

  it("sends nothing outside production", () => {
    reportBars([bar]);
    expect(posthog.capture).not.toHaveBeenCalled();
  });
});
