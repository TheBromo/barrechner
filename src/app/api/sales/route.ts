import { NextResponse, type NextRequest } from "next/server";
import { DatabaseError } from "@/lib/db";
import { resolveHost } from "@/lib/hostname";
import { logError } from "@/lib/log";
import { enforceRateLimit } from "@/lib/rate-limit";
import { storeSales } from "@/lib/sales";

/** A whole team often shares one IP address, so this only stops scripts. */
const REQUESTS_PER_HOUR = 6000;

/**
 * `POST /api/sales` receives completed orders from the calculator of a bar, on the address of that bar.
 *
 * The body is a `SalesRequest`. Status 204 means that the device can forget the orders, even if some
 * did not fit the menu and were left out. With any other status it keeps them and tries again.
 */
export async function POST(request: NextRequest) {
  const context = resolveHost(request.headers.get("host") ?? "");
  if (context.kind !== "tenant") return new NextResponse(null, { status: 404 });
  try {
    await enforceRateLimit(`sales:${context.slug}`, REQUESTS_PER_HOUR, 60 * 60);
    await storeSales(context.slug, await request.json().catch(() => null));
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (!(error instanceof DatabaseError)) return new NextResponse(null, { status: 429 });
    logError("sales.store", error);
    return new NextResponse(null, { status: 503 });
  }
}
