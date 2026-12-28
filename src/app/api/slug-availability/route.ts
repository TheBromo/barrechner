import { NextResponse, type NextRequest } from "next/server";
import { isSlugAvailable, suggestSlug } from "@/lib/bars";
import { DatabaseError } from "@/lib/db";
import { userMessage } from "@/lib/errors";
import { logError } from "@/lib/log";
import { validateSlug } from "@/lib/slug";
import { enforceRateLimit } from "@/lib/rate-limit";

/**
 * `GET /api/slug-availability?slug=…` checks whether an address is free.
 *
 * The response contains `available` and, if the address is taken, a `suggestion` for a similar one.
 * The suggestion is `null` if there is none. An invalid address or too many requests return status 400
 * with an `error` message in German.
 */
export async function GET(request: NextRequest) {
  try {
    await enforceRateLimit("slug-check", 80, 60 * 60);
    const slug = validateSlug(request.nextUrl.searchParams.get("slug") ?? "");
    const available = await isSlugAvailable(slug);
    return NextResponse.json({ slug, available, suggestion: available ? null : await suggestSlug(slug) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof DatabaseError) logError("slug.check", error);
    return NextResponse.json({ available: false, error: userMessage(error, "Anfrage konnte nicht geprüft werden.") }, { status: 400 });
  }
}
