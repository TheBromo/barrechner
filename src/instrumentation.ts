import type { Instrumentation } from "next";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") (await import("@/lib/tracing")).startTracing();
}

/** Reports errors that no code has caught. Caught errors are reported by `logError`. */
export const onRequestError: Instrumentation.onRequestError = async (error, _request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs" || (error instanceof Error && "logged" in error)) return;
  const { reportServerError } = await import("@/lib/report");
  reportServerError(error, { route: context.routePath, route_type: context.routeType });
};
