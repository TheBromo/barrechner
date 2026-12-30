import { NextResponse, type NextRequest } from "next/server";
import { GUEST_ORDER_PATH } from "@/lib/guest-order";
import { resolveHost } from "@/lib/hostname";
import { configuredRootDomain } from "@/lib/urls";

// Paths a tenant host serves besides static assets, which the matcher already excludes.
const TENANT_PATHS = new Set(["/", GUEST_ORDER_PATH, "/manifest.webmanifest", "/api/feedback", "/api/sales"]);

export function proxy(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  const root = configuredRootDomain();
  const { pathname } = request.nextUrl;
  if (host.replace(/:\d+$/, "").toLowerCase() === `www.${root}`) {
    return NextResponse.redirect(new URL(pathname + request.nextUrl.search, `https://${root}`), 308);
  }
  const context = resolveHost(host, root);
  if (context.kind === "tenant") {
    if (!TENANT_PATHS.has(pathname)) return new NextResponse(null, { status: 404 });
    if (pathname !== "/" && pathname !== GUEST_ORDER_PATH) return NextResponse.next();
    const url = request.nextUrl.clone();
    url.pathname = `/b/${context.slug}${pathname === "/" ? "" : pathname}`;
    return NextResponse.rewrite(url);
  }
  // Calculators only render on their own subdomain, so their service worker never controls the platform.
  if (pathname === "/b" || pathname.startsWith("/b/")) return new NextResponse(null, { status: 404 });
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|icon-192.png|icon-512.png|sw.js|.*\\.(?:png|jpg|jpeg|gif|webp|svg)$).*)"] };
