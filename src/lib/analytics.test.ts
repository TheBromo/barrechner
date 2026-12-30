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
  track("bar_published", { first: true });
  reportError(Object.assign(new Error("from the server"), { digest: "1" }));
  reportError(new Error("broken"));
  await vi.waitFor(() => expect(posthog.captureException).toHaveBeenCalledExactlyOnceWith(new Error("broken")));
  expect(posthog.capture).toHaveBeenCalledWith("bar_published", { first: true });
  expect(posthog.init).toHaveBeenCalledWith("phc_test", expect.objectContaining({ cookieless_mode: "always", autocapture: false, disable_session_recording: true }));
});

it("records sales by drink and takes a restored order back", async () => {
  const { startAnalytics, trackOrder } = await import("./analytics");
  const lines = [{ key: "lager:3dl", drinkName: "Lager", variantLabel: "3 dl", price: 550, qty: 2 }, { key: "wein:1dl", drinkName: "Wein", variantLabel: "1 dl", price: 600, qty: 1 }];
  startAnalytics();
  trackOrder("order_completed", lines, "card");
  trackOrder("order_restored", lines, "card");
  await vi.waitFor(() => expect(posthog.capture).toHaveBeenCalledTimes(6));
  expect(posthog.capture).toHaveBeenCalledWith("order_completed", { payment: "card", drinks: 3, total_chf: 17 });
  expect(posthog.capture).toHaveBeenCalledWith("drink_sold", { drink: "Lager", size: "3 dl", price_chf: 5.5, quantity: 2, amount_chf: 11, payment: "card" });
  const sold = posthog.capture.mock.calls.filter(([event]) => event === "drink_sold");
  expect(sold.reduce((sum, [, line]) => sum + line.amount_chf, 0)).toBe(0);
});

it.each([["doNotTrack", "1"], ["globalPrivacyControl", true]])("sends nothing if the browser sets %s", async (signal, value) => {
  vi.stubGlobal("navigator", { [signal]: value });
  const { startAnalytics, track } = await import("./analytics");
  startAnalytics();
  track("bill_opened");
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(posthog.init).not.toHaveBeenCalled();
});
