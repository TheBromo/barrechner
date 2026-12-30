import Link from "next/link";
import { Icon } from "@/components/ui";
import { getOwnedBar } from "@/lib/data";
import { formatPrice } from "@/lib/format";
import { DEFAULT_SIZE } from "@/lib/menu";
import { salesReport } from "@/lib/sales";

const dayFormat = new Intl.DateTimeFormat("de-CH", { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const formatDay = (day: string) => dayFormat.format(new Date(`${day}T00:00:00Z`));
const count = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;

/** Shows the owner what the team of a bar sold, per day or for all days together. */
export default async function SalesPage({ params, searchParams }: { params: Promise<{ barId: string }>; searchParams: Promise<{ tag?: string | string[] }> }) {
  const [{ barId }, { tag }] = await Promise.all([params, searchParams]);
  const { config, status } = await getOwnedBar(barId);
  const report = await salesReport(barId, typeof tag === "string" ? tag : undefined);
  const showTwint = Boolean(config.twintCode || config.twintLink) || report.twint > 0;
  const busiest = Math.max(...report.hours.map((hour) => hour.amount), 1);
  return (
    <div className="screen">
      <header className="top-bar">
        <Link href={status === "archived" ? "/dashboard/bars" : `/dashboard/bars/${barId}`} className="icon-button" aria-label="Zurück"><Icon name="back" /></Link>
      </header>
      <main className="screen-body pb-10">
        <div>
          <h1 className="screen-title">Verkäufe</h1>
          <p className="muted mt-1">{config.displayName}</p>
        </div>
        {report.days.length === 0 ? (
          <p>Noch keine Verkäufe. Sobald dein Team im Rechner eine Bestellung abschliesst, erscheint sie hier.</p>
        ) : <>
          {report.days.length > 1 && (
            <nav aria-label="Zeitraum" className="day-bar">
              {report.days.map((day) => <Link key={day} href={`?tag=${day}`} aria-current={day === report.day ? "page" : undefined}>{formatDay(day)}</Link>)}
              <Link href="?tag=alle" aria-current={report.day === null ? "page" : undefined}>Alle Tage</Link>
            </nav>
          )}
          <section className="grid gap-3 rounded-[18px] border border-[#dcdad2] bg-white p-4">
            <div>
              <h2 className="muted">{report.day ? formatDay(report.day) : "Alle Tage"}</h2>
              <p className="text-4xl font-black tracking-tight">CHF {formatPrice(report.cash + report.card + report.twint)}</p>
              <p className="muted">{count(report.orders, "Bestellung", "Bestellungen")}, {count(report.quantity, "Getränk", "Getränke")}</p>
            </div>
            <dl className={`grid gap-3 ${showTwint ? "grid-cols-3" : "grid-cols-2"} border-t border-[#ece9e0] pt-3`}>
              <div><dt className="muted">Bar</dt><dd className="text-xl font-bold">{formatPrice(report.cash)}</dd></div>
              <div><dt className="muted">Karte</dt><dd className="text-xl font-bold">{formatPrice(report.card)}</dd></div>
              {showTwint && <div><dt className="muted">TWINT</dt><dd className="text-xl font-bold">{formatPrice(report.twint)}</dd></div>}
            </dl>
          </section>
          <section className="grid gap-2">
            <h2 className="text-lg font-bold">Getränke</h2>
            <ul className="card-list">
              {report.drinks.map((item) => (
                <li key={`${item.drink}:${item.size}`}>
                  <strong className="min-w-12 text-lg tabular-nums">{item.quantity} ×</strong>
                  <span className="min-w-0 flex-1">
                    <strong className="block break-words">{item.drink}{item.size !== DEFAULT_SIZE && ` ${item.size}`}</strong>
                    <span className="muted">{item.quantity - item.cardQuantity - item.twintQuantity} bar, {item.cardQuantity} mit Karte{showTwint && `, ${item.twintQuantity} mit TWINT`}</span>
                  </span>
                  <span className="tabular-nums">{formatPrice(item.amount)}</span>
                </li>
              ))}
            </ul>
          </section>
          {report.hours.length > 0 && (
            <section className="grid gap-2">
              <h2 className="text-lg font-bold">Umsatz pro Stunde</h2>
              <ul className="hour-chart">
                {report.hours.map(({ hour, orders, amount }) => (
                  <li key={hour}>
                    <span>{String(hour).padStart(2, "0")}:00</span>
                    <span aria-hidden="true" className="hour-track">{amount > 0 && <span style={{ width: `${(amount / busiest) * 100}%` }} />}</span>
                    <span className="text-right"><strong className="block">{formatPrice(amount)}</strong><span className="muted">{count(orders, "Bestellung", "Bestellungen")}</span></span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <p className="muted">Ein Tag dauert von 06:00 bis 06:00 Uhr am nächsten Morgen. Geräte ohne Internet melden ihre Verkäufe, sobald sie wieder online sind und der Rechner offen ist. Die Zahlen sind eine Hilfe und ersetzen keine Abrechnung.</p>
        </>}
      </main>
    </div>
  );
}
