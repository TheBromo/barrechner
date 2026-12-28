import { hostnameWithoutPort, resolveHost } from "./hostname";
import { configuredRootDomain } from "./urls";

/** Project token of PostHog. It can only send data and is visible in the browser anyway. */
export const POSTHOG_KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY ?? "";

/** Set only to test against another server. Data is then also sent outside production. */
const HOST_OVERRIDE = process.env.NEXT_PUBLIC_POSTHOG_HOST;

export const POSTHOG_HOST = HOST_OVERRIDE || "https://eu.i.posthog.com";

/** Server only. Previews and local servers send nothing, so they do not distort the statistics. */
export const serverTelemetryEnabled = () => Boolean(POSTHOG_KEY && (HOST_OVERRIDE || process.env.VERCEL_ENV === "production"));

/** Browser counterpart of {@link serverTelemetryEnabled}. */
export function browserTelemetryEnabled(host: string): boolean {
  const name = hostnameWithoutPort(host);
  const root = configuredRootDomain();
  return Boolean(POSTHOG_KEY && (HOST_OVERRIDE || name === root || name.endsWith(`.${root}`)));
}

export type Area = "calculator" | "admin" | "website";

const PUBLIC_PATHS = new Set(["/", "/agb", "/datenschutz", "/konto-geloescht"]);

/** Tells which part of Barrechner a page belongs to. The setup on the start page counts as admin area. */
export function areaOf(host: string, pathname: string, search = ""): Area {
  if (resolveHost(host).kind === "tenant") return "calculator";
  return PUBLIC_PATHS.has(pathname) && !setupStep(search) ? "website" : "admin";
}

/** The current step of the setup, or `null` outside of it. */
export const setupStep = (search: string) => new URLSearchParams(search).get("schritt");

const UUID = /[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/gi;

/** Replaces the IDs of bars in a path, which also groups the pages of all bars in the statistics. */
export const maskIds = (text: string) => text.replace(UUID, "[id]");

/**
 * Removes everything private from an address.
 *
 * The link for a new password carries a secret token in its query, so only the setup step is kept.
 */
export function cleanUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return maskIds(value.split(/[?#]/)[0]);
  }
  const step = setupStep(url.search);
  return `${url.origin}${maskIds(url.pathname)}${step ? `?schritt=${encodeURIComponent(step)}` : ""}`;
}

/** Removes email addresses, IDs and the queries of links from an error message. */
export const cleanMessage = (text: string) => maskIds(text)
  .replace(/(https?:\/\/[^\s?#"']+)[?#][^\s"']*/g, "$1")
  .replace(/[^\s@<>()"':,;]+@[^\s@<>()"':,;]+\.[a-z]{2,}/gi, "[email]");

type Properties = Record<string, unknown>;

/** Applies {@link cleanUrl} and {@link cleanMessage} to the properties of a PostHog event. */
export function cleanProperties(properties: Properties): Properties {
  return Object.fromEntries(Object.entries(properties).map(([key, value]) => {
    if (key === "$exception_list" && Array.isArray(value)) {
      return [key, value.map((item: { value?: unknown }) => ({ ...item, value: typeof item.value === "string" ? cleanMessage(item.value) : item.value }))];
    }
    if (typeof value === "string" && (/^https?:\/\//.test(value) || key.endsWith("pathname"))) return [key, cleanUrl(value)];
    return [key, value];
  }));
}
