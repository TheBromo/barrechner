import { NextResponse, type NextRequest } from "next/server";
import { isSlugAvailable } from "@/lib/bars";
import { DatabaseError } from "@/lib/db";
import { userMessage } from "@/lib/errors";
import { logError } from "@/lib/log";
import { validateSlug } from "@/lib/slug";
import { enforceRateLimit } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  try {
    await enforceRateLimit("slug-check", 80, 60 * 60);
    const slug = validateSlug(request.nextUrl.searchParams.get("slug") ?? "");
    return NextResponse.json({ slug, available: await isSlugAvailable(slug) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof DatabaseError) logError("slug.check", error);
    return NextResponse.json({ available: false, error: userMessage(error, "Anfrage konnte nicht geprüft werden.") }, { status: 400 });
  }
}
