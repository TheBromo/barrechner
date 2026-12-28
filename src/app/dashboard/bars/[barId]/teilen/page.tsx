import Link from "next/link";
import { redirect } from "next/navigation";
import { renderSVG } from "uqr";
import ShareActions from "@/components/ShareActions";
import { getOwnedBar } from "@/lib/data";
import { configuredRootDomain, tenantOrigin } from "@/lib/urls";

/** Shows the link and the QR code of a published bar. Drafts lead back to the editor. */
export default async function SharePage({ params }: { params: Promise<{ barId: string }> }) {
  const { barId } = await params;
  const { slug, status, published } = await getOwnedBar(barId);
  if (status === "archived" || !published) redirect(`/dashboard/bars/${barId}`);
  const url = tenantOrigin(slug);
  const qrSvg = renderSVG(url, { border: 2 });
  return (
    <div className="screen">
      <main className="screen-body pt-8">
        <h1 className="screen-title">{published.displayName} ist live</h1>
        <div className="grid place-items-center gap-3 rounded-[18px] border border-[#dcdad2] bg-white p-5 text-center">
          <div role="img" aria-label="QR-Code zum Rechner" className="w-58 max-w-full" dangerouslySetInnerHTML={{ __html: qrSvg }} />
          <a href={url} target="_blank" rel="noreferrer" className="flex min-h-11 max-w-full items-center font-bold break-all">{slug}.{configuredRootDomain()}</a>
        </div>
        <p>Dein Team braucht nur den Link, kein Konto.</p>
      </main>
      <div className="screen-actions">
        <ShareActions url={url} title={published.displayName} slug={slug} qrSvg={qrSvg} />
        <Link href={`/dashboard/bars/${barId}`} className="link-button">Zur Bar</Link>
      </div>
    </div>
  );
}
