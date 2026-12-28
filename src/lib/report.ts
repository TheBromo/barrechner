import "server-only";
import { trace } from "@opentelemetry/api";
import { waitUntil } from "@vercel/functions";
import { PostHog } from "posthog-node";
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
