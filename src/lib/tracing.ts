import type { ReadableSpan, SpanExporter } from "@opentelemetry/sdk-trace-base";
import { OTLPHttpProtoTraceExporter, registerOTel } from "@vercel/otel";
import { POSTHOG_HOST, POSTHOG_KEY, cleanUrl, serverTelemetryEnabled } from "./telemetry";

/** Attributes that describe the visitor or repeat the query of an address. */
const PRIVATE_ATTRIBUTE = /user_agent|client|peer\.(?:ip|address)|url\.query|header|cookie/;

/**
 * Removes private data from a span.
 *
 * Next.js records full addresses, including the token of a link for a new password. Uploaded menus are
 * readable for everyone who knows their address, so only the server name of other services is kept.
 */
export function cleanSpan(span: ReadableSpan): ReadableSpan {
  const clean = (text: string) => text.replace(/(?:https?:\/\/|\/)[^\s]*/g, (address) => {
    if (address.startsWith("/")) return cleanUrl(address);
    try {
      return new URL(address).origin;
    } catch {
      return "[url]";
    }
  });
  const attributes = Object.fromEntries(Object.entries(span.attributes)
    .filter(([key]) => !PRIVATE_ATTRIBUTE.test(key))
    .map(([key, value]) => [key, typeof value === "string" ? clean(value) : value]));
  // Error messages are reported separately by `reportServerError`.
  const status = { code: span.status.code };
  return Object.create(span, {
    name: { value: clean(span.name) },
    attributes: { value: attributes },
    events: { value: [] },
    status: { value: status },
  });
}

class CleaningExporter implements SpanExporter {
  constructor(private readonly target: SpanExporter) {}
  export(spans: ReadableSpan[], done: Parameters<SpanExporter["export"]>[1]) { this.target.export(spans.map(cleanSpan), done); }
  shutdown() { return this.target.shutdown(); }
  async forceFlush() { await this.target.forceFlush?.(); }
}

/** Sends the duration of requests, database queries and calls to other services to PostHog. */
export function startTracing() {
  if (!serverTelemetryEnabled()) return;
  registerOTel({
    serviceName: "barrechner",
    // Next.js already records every `fetch`.
    instrumentations: [],
    traceExporter: new CleaningExporter(new OTLPHttpProtoTraceExporter({
      url: `${POSTHOG_HOST}/i/v1/traces`,
      headers: { Authorization: `Bearer ${POSTHOG_KEY}` },
    })),
  });
}
