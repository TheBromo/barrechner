import type { Metadata } from "next";
import { redirect } from "next/navigation";
import GuestOrder from "@/components/GuestOrder";
import PageColor from "@/components/PageColor";
import { findRevision } from "@/lib/bars";
import { getPublicBar } from "@/lib/data";
import { GUEST_ORDER_PATH, readGuestOrder } from "@/lib/guest-order";
import { linkProvider } from "@/lib/twint";
import { tenantOrigin } from "@/lib/urls";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Deine Bestellung", robots: { index: false, follow: false } };

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ v?: string | string[]; o?: string | string[] }> };

/** The order of a guest, who opens this page with the QR code on the phone of the team. */
export default async function GuestOrderPage({ params, searchParams }: Props) {
  const [{ slug }, { v, o }] = await Promise.all([params, searchParams]);
  const version = typeof v === "string" && /^\d{1,9}$/.test(v) ? Number(v) : 0;
  const order = typeof o === "string" ? o : "";
  const bar = await getPublicBar(slug);
  if (bar.kind === "redirect") redirect(`${tenantOrigin(bar.slug)}${GUEST_ORDER_PATH}?${new URLSearchParams({ v: String(version), o: order })}`);
  if (bar.kind === "published") {
    const { config } = bar;
    // A phone without internet may still use older prices. The payment always goes to the current link.
    const menu = version === config.revision ? config : await findRevision(slug, version);
    const lines = menu && readGuestOrder(menu, order);
    if (lines && config.twintCode && linkProvider(config.twintCode)) {
      return <>
        <PageColor color={config.theme.background} bottom="var(--bar-surface)" />
        <GuestOrder bar={{ displayName: config.displayName, logoUrl: config.logoUrl, logoEmoji: config.logoEmoji, theme: config.theme }} lines={lines} link={config.twintCode} />
      </>;
    }
  }
  return <main className="tenant-status"><PageColor color="#101a17" /><h1>Bestellung nicht gefunden.</h1><p>Lass dir den Code an der Bar nochmals zeigen.</p></main>;
}
