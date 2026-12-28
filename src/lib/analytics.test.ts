// @vitest-environment jsdom

import { afterEach, beforeEach, expect, it, vi } from "vitest";

const posthog = { init: vi.fn(), capture: vi.fn(), captureException: vi.fn() };
vi.mock("posthog-js/dist/module.slim.no-external", () => ({ default: posthog }));
vi.mock("posthog-js/dist/extension-bundles", () => ({ AnalyticsExtensions: {}, ErrorTrackingExtensions: {} }));

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "http://posthog.test");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

it("works without cookies and reports events and browser errors", async () => {
  const { startAnalytics, track, reportError } = await import("./analytics");
  startAnalytics();
  track("order_completed", { payment: "cash" });
  reportError(Object.assign(new Error("from the server"), { digest: "1" }));
  reportError(new Error("broken"));
  await vi.waitFor(() => expect(posthog.captureException).toHaveBeenCalledExactlyOnceWith(new Error("broken")));
  expect(posthog.capture).toHaveBeenCalledWith("order_completed", { payment: "cash" });
  expect(posthog.init).toHaveBeenCalledWith("phc_test", expect.objectContaining({ cookieless_mode: "always", autocapture: false, disable_session_recording: true }));
});

it.each([["doNotTrack", "1"], ["globalPrivacyControl", true]])("sends nothing if the browser sets %s", async (signal, value) => {
  vi.stubGlobal("navigator", { [signal]: value });
  const { startAnalytics, track } = await import("./analytics");
  startAnalytics();
  track("bill_opened");
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(posthog.init).not.toHaveBeenCalled();
});
