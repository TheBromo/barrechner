import "server-only";
import { createHash } from "crypto";
import { headers } from "next/headers";
import { query } from "@/lib/db";

export async function enforceRateLimit(scope: string, limit: number, windowSeconds: number) {
  const requestHeaders = await headers();
  const ip = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const key = createHash("sha256").update(`${scope}:${ip}`).digest("hex");
  const [row] = await query<{ attempts: number }>(
    `insert into rate_limits as current(key, attempts, window_started_at) values($1, 1, now())
     on conflict (key) do update set
       attempts = case when current.window_started_at < now() - make_interval(secs => $2) then 1 else current.attempts + 1 end,
       window_started_at = case when current.window_started_at < now() - make_interval(secs => $2) then now() else current.window_started_at end
     returning attempts`,
    [key, windowSeconds],
  );
  if (row.attempts > limit) throw new Error("Zu viele Versuche. Bitte später erneut versuchen.");
}
