import "server-only";
import { randomUUID } from "node:crypto";
import { trace } from "@opentelemetry/api";
import { waitUntil } from "@vercel/functions";
import { PostHog } from "posthog-node";
import { ServiceError } from "./errors";
import { POSTHOG_HOST, POSTHOG_KEY, cleanProperties, serverTelemetryEnabled } from "./telemetry";

let client: PostHog | undefined;

/**
 * Sends an error on the server to PostHog.
 *
 * It is linked to the trace of the request, but not to the user.
 */
export function reportServerError(error: unknown, properties: Record<string, unknown> = {}) {
  if (!serverTelemetryEnabled()) return;
  client ??= new PostHog(POSTHOG_KEY, {
    host: POSTHOG_HOST,
    beforeSend: (event) => event && { ...event, properties: cleanProperties(event.properties ?? {}) },
  });
  const traceId = trace.getActiveSpan()?.spanContext().traceId;
  // Vercel stops the function after the response, unless it is told to wait.
  waitUntil(client.captureExceptionImmediate(error, { properties: { ...properties, area: "server", ...(traceId ? { trace_id: traceId } : {}) } }).catch(() => {}));
}

/** Where feedback comes from: the calculator of a bar, or a signed-in owner. */
export type FeedbackSource = { slug: string } | { ownerEmail: string };

/**
 * Stores feedback in PostHog as the event `feedback_sent`.
 *
 * It throws if PostHog does not accept the event, so that nobody is thanked for feedback that is lost.
 * The client above hides such failures. Outside production, the feedback is only printed to the console.
 */
export async function sendFeedback(message: string, source: FeedbackSource) {
  const properties = "slug" in source
    ? { area: "calculator", bar: source.slug, message }
    : { area: "admin", owner_email: source.ownerEmail, message };
  if (!serverTelemetryEnabled()) {
    if (process.env.VERCEL_ENV === "production") throw new ServiceError("NEXT_PUBLIC_POSTHOG_KEY fehlt.");
    console.info("Feedback:", properties);
    return;
  }
  const response = await fetch(`${POSTHOG_HOST}/i/v0/e/`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      api_key: POSTHOG_KEY,
      event: "feedback_sent",
      // A new ID each time and no profile, so feedback is not linked to a person or to the statistics.
      distinct_id: randomUUID(),
      properties: { ...properties, $process_person_profile: false, $geoip_disable: true },
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new ServiceError(`PostHog antwortet mit ${response.status}: ${(await response.text()).slice(0, 300)}`);
}
