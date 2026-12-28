import Link from "next/link";
import { signOutAction } from "@/app/auth/actions";
import { restoreBarAction } from "@/app/dashboard/actions";
import BarRow from "@/components/BarRow";
import FeedbackButton from "@/components/FeedbackButton";
import LegalLinks from "@/components/LegalLinks";
import { Icon } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { MAX_ACTIVE_BARS } from "@/lib/bars";
import { listOwnedBars } from "@/lib/data";

/** Lists the owner's bars and archived bars, together with the account settings. */
export default async function BarsPage() {
  const [user, bars] = await Promise.all([requireUser(), listOwnedBars()]);
  const active = bars.filter((bar) => bar.status === "active");
  const archived = bars.filter((bar) => bar.status === "archived");
  const full = active.length >= MAX_ACTIVE_BARS;
  return (
    <div className="screen">
      <main className="screen-body pt-6 pb-10">
        <h1 className="screen-title">Deine Bars</h1>
        <div className="card-list">
          {active.map((bar) => <BarRow key={bar.id} id={bar.id} label={bar.label} live={bar.publishedRevision !== null} />)}
          {full
            ? <p className="muted">Mehr als {MAX_ACTIVE_BARS} Bars gehen nicht. Archiviere eine, um Platz zu machen.</p>
            : <Link href="/dashboard/bars/neu" className="font-bold"><Icon name="plus" />Neue Bar</Link>}
        </div>
        {archived.length > 0 && (
          <section className="grid gap-2">
            <h2 className="text-lg font-bold">Archiv</h2>
            <p className="muted">Archivierte Bars werden nach 30 Tagen gelöscht.</p>
            <div className="card-list">
              {archived.map((bar) => (
                <form key={bar.id} action={restoreBarAction.bind(null, bar.id)}><strong className="min-w-0 flex-1 truncate">{bar.label}</strong>{bar.publishedRevision !== null && <Link href={`/dashboard/bars/${bar.id}/verkauf`} className="icon-button" aria-label={`Verkäufe von ${bar.label}`}><Icon name="chart" /></Link>}<button className="link-button" disabled={full}>Zurückholen</button></form>
              ))}
            </div>
          </section>
        )}
        <section className="grid gap-2">
          <h2 className="text-lg font-bold">Konto</h2>
          <div className="card-list">
            <p className="break-all">{user.email}</p>
            <Link href="/passwort-neu"><span className="flex-1">Passwort ändern</span><Icon name="forward" /></Link>
            <form action={signOutAction} className="p-0"><button className="min-h-14 w-full px-4 text-left">Abmelden</button></form>
            <Link href="/dashboard/konto" className="danger-text">Konto löschen</Link>
          </div>
        </section>
        <LegalLinks><FeedbackButton /></LegalLinks>
      </main>
    </div>
  );
}
