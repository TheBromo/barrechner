import type { PostHog } from "posthog-js/dist/module.slim.no-external";
import type { OrderLine } from "./order-storage";
import type { Payment } from "./sales-outbox";
import { POSTHOG_HOST, POSTHOG_KEY, areaOf, browserTelemetryEnabled, cleanProperties, setupStep } from "./telemetry";

type OrderSummary = { payment: Payment; drinks: number; total_chf: number };

/**
 * Events of the browser and their properties.
 *
 * They never contain names of people or email addresses. The privacy policy lists what they contain.
 */
type Events = {
  // Calculator
  bill_opened: undefined;
  twint_code_shown: undefined;
  /** A guest went from the order page to the payment. Whether they paid is not known. */
  guest_payment_opened: { with_tip: boolean };
  order_completed: OrderSummary;
  /** The team brought a completed order back. It counts as not sold until it is completed again. */
  order_restored: OrderSummary;
  /**
   * One line of a completed order, so that sales can be grouped by drink. A restored order sends its
   * lines again with a negative quantity and amount, so that the sums stay right.
   */
  drink_sold: { drink: string; size: string; price_chf: number; quantity: number; amount_chf: number; payment: Payment };
  new_prices_shown: undefined;
  /** The calculator could not be stored on the device, so it does not open without internet. */
  offline_setup_failed: { reason: string };
  // Admin area
  menu_chosen: { file_type: string };
  setup_without_menu: undefined;
  signed_up: undefined;
  signed_in: undefined;
  menu_import_finished: { ok: boolean; seconds: number; drinks?: number; reason?: string };
  bar_named: undefined;
  bar_published: { first: boolean };
  draft_discarded: undefined;
  twint_code_saved: undefined;
  twint_code_removed: undefined;
  calculator_tested: undefined;
  link_shared: undefined;
  qr_saved: undefined;
  /** A message that told the owner that something did not work. */
  problem_shown: { message: string };
};

let client: Promise<PostHog | null> | undefined;

async function load(): Promise<PostHog | null> {
  // The bundles without external scripts: nothing is loaded from other servers, and the service worker
  // can keep all of it for offline use.
  const [{ default: posthog }, { AnalyticsExtensions, ErrorTrackingExtensions }] = await Promise.all([
    import("posthog-js/dist/module.slim.no-external"),
    import("posthog-js/dist/extension-bundles"),
  ]);
  posthog.init(POSTHOG_KEY, {
    api_host: POSTHOG_HOST,
    extensionClasses: { historyAutocapture: AnalyticsExtensions.historyAutocapture, ...ErrorTrackingExtensions },
    // No cookies and nothing in the browser storage. PostHog counts visitors with a hash that changes daily.
    cookieless_mode: "always",
    person_profiles: "never",
    capture_pageview: { path: true, search: true },
    capture_pageleave: true,
    // Clicks are not recorded automatically, because every tap on a drink would be an event.
    autocapture: false,
    capture_heatmaps: false,
    capture_dead_clicks: false,
    capture_performance: false,
    // `startAnalytics` listens for errors itself, to catch those that happen before this file is loaded.
    capture_exceptions: false,
    disable_session_recording: true,
    disable_surveys: true,
    disable_external_dependency_loading: true,
    advanced_disable_flags: true,
    before_send: (event) => {
      if (!event) return null;
      const step = setupStep(location.search);
      event.properties = {
        ...cleanProperties(event.properties),
        area: areaOf(location.host, location.pathname, location.search),
        ...(step ? { setup_step: step } : {}),
      };
      return event;
    },
  });
  return posthog;
}

/** Runs `use` once PostHog is loaded. Problems with the statistics must never disturb the app. */
function withClient(use: (posthog: PostHog) => void) {
  void client?.then((posthog) => { if (posthog) use(posthog); }).catch(() => {});
}

/** Records what a visitor does. Does nothing outside of production. */
export function track<Name extends keyof Events>(event: Name, ...[properties]: Events[Name] extends undefined ? [] : [Events[Name]]) {
  withClient((posthog) => posthog.capture(event, properties));
}

/** Records the sale of an order, or takes it back if the order is `restored`. Prices are in Rappen. */
export function trackOrder(event: "order_completed" | "order_restored", lines: OrderLine[], payment: Payment) {
  const sign = event === "order_restored" ? -1 : 1;
  track(event, {
    payment,
    drinks: lines.reduce((sum, line) => sum + line.qty, 0),
    total_chf: lines.reduce((sum, line) => sum + line.price * line.qty, 0) / 100,
  });
  for (const line of lines) {
    track("drink_sold", {
      drink: line.drinkName, size: line.variantLabel, price_chf: line.price / 100,
      quantity: sign * line.qty, amount_chf: (sign * line.price * line.qty) / 100, payment,
    });
  }
}

/** Reports an error in the browser. An error with a `digest` comes from the server, which has already reported it. */
export function reportError(error: unknown) {
  if (error instanceof Error && "digest" in error) return;
  withClient((posthog) => posthog.captureException(error));
}

/**
 * Tells whether the browser asks not to be tracked. The privacy policy offers this as the way to opt out.
 *
 * PostHog has the option `respect_dnt` for this, but ignores it without cookies.
 */
const optedOut = () => navigator.doNotTrack === "1" || (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl === true;

/** Loads PostHog in the background and starts to record page views and errors. */
export function startAnalytics() {
  if (client || optedOut() || !browserTelemetryEnabled(location.host)) return;
  client = load().catch(() => null);
  window.addEventListener("error", (event) => { if (event.error) reportError(event.error); });
  window.addEventListener("unhandledrejection", (event) => reportError(event.reason));
}
