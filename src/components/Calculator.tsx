"use client";

import { useEffect, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { track, trackOrder } from "@/lib/analytics";
import type { Drink, Menu, Variant } from "@/lib/types";
import { visibleBillOptions } from "@/lib/bill";
import { formatPrice, parsePrice } from "@/lib/format";
import { guestOrderPath } from "@/lib/guest-order";
import { DEFAULT_SIZE } from "@/lib/menu";
import { themeVariables } from "@/lib/theme";
import { platformOrigin } from "@/lib/urls";
import { decodeStoredOrder, encodeStoredOrder, type OrderLine } from "@/lib/order-storage";
import { recordSale, startSendingSales, voidSale, type OutgoingSale, type Payment } from "@/lib/sales-outbox";
import FeedbackSheet from "./FeedbackSheet";
import GuestOrder from "./GuestOrder";
import MenuBoard, { BarLogo } from "./MenuBoard";
import PageColor, { BottomEdge } from "./PageColor";
import { TwintPayment } from "./TwintCode";
import { Icon, Sheet } from "./ui";

/** How long a finished order can be brought back, in milliseconds. */
const UNDO_TIMEOUT_MS = 7000;

/** What the bar at the bottom says after an order. */
const PAID_LABELS: Record<Payment, string> = { cash: "Bar bezahlt", card: "Mit Karte bezahlt", twint: "Mit TWINT bezahlt" };

/** Calls `notify` when the device goes online or offline. Returns a function that stops this. */
function subscribeToConnection(notify: () => void) {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => { window.removeEventListener("online", notify); window.removeEventListener("offline", notify); };
}

/** Returns the label of a size, or an empty string for {@link DEFAULT_SIZE}. */
const formatSize = (label: string) => (label === DEFAULT_SIZE ? "" : label);

type Props = {
  menu: Menu;
  /** Address of the bar. Each bar has its own saved order. */
  slug: string;
  /** Tries out a draft. The order is not saved and the calculator is not stored for offline use. */
  preview?: boolean;
  /** Shown below the header. */
  toolbar?: ReactNode;
};

/**
 * The price calculator that the team of a bar uses.
 *
 * A tap on a drink adds it to the order, and the total opens the bill. The order is saved on the
 * device, so it survives a reload. After the first visit, the calculator also works offline.
 */
export default function Calculator({ menu, slug, preview = false, toolbar }: Props) {
  const storageKey = `barrechner-order:${slug}`;
  const categories = menu.categories.filter((category) => category.drinks.some((drink) => drink.active));
  const [order, setOrder] = useState<OrderLine[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [staleOrder, setStaleOrder] = useState<OrderLine[]>([]);
  const [cleared, setCleared] = useState<{ order: OrderLine[]; payment: Payment; sale: OutgoingSale | null } | null>(null);
  const [billOpen, setBillOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const online = useSyncExternalStore(subscribeToConnection, () => navigator.onLine, () => true);

  // Restore an unfinished order after a reload or a locked phone. This has to run after hydration,
  // because localStorage does not exist on the server.
  useEffect(() => {
    if (preview) return;
    const stored = decodeStoredOrder(localStorage.getItem(storageKey), menu.revision);
    /* eslint-disable react-hooks/set-state-in-effect -- localStorage is an external system and must hydrate after mount. */
    setOrder(stored.lines);
    setStaleOrder(stored.stale);
    setLoaded(true);
    if (stored.stale.length) track("new_prices_shown");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [menu.revision, preview, storageKey]);
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(storageKey, encodeStoredOrder(menu.revision, order));
    } catch {
      // The storage is full or blocked. The calculator still works, but the order is lost on a reload.
    }
  }, [loaded, menu.revision, order, storageKey]);
  useEffect(() => {
    if (!preview && "serviceWorker" in navigator) {
      void (async () => {
        const registration = await navigator.serviceWorker.register("/sw.js");
        await navigator.serviceWorker.ready;
        const loadedResources = performance.getEntriesByType("resource")
          .map((entry) => entry.name)
          .filter((url) => url.startsWith(location.origin));
        const tenantImages = [menu.logoUrl, ...menu.categories.map((category) => category.image)].filter(Boolean);
        registration.active?.postMessage({ type: "CACHE_PAGE", urls: ["/", ...loadedResources, ...tenantImages] });
      })().catch((error: unknown) => {
        // The calculator works without the service worker, but not after a reload without internet.
        // A failure is normal if the connection is gone, and worth knowing about if it is not.
        if (navigator.onLine) track("offline_setup_failed", { reason: error instanceof Error ? error.name : "unknown" });
      });
    }
  }, [menu.categories, menu.logoUrl, preview]);
  useEffect(() => (preview ? undefined : startSendingSales(slug)), [preview, slug]);
  useEffect(() => {
    if (!cleared) return;
    const timer = setTimeout(() => setCleared(null), UNDO_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [cleared]);

  const total = order.reduce((sum, line) => sum + line.price * line.qty, 0);
  const count = order.reduce((sum, line) => sum + line.qty, 0);
  const quantities = new Map(order.map((line) => [line.key, line.qty]));

  function add(drink: Drink, variant: Variant) {
    const key = `${drink.id}:${variant.id}`;
    setCleared(null);
    setOrder((lines) => lines.some((line) => line.key === key)
      ? lines.map((line) => (line.key === key ? { ...line, qty: line.qty + 1 } : line))
      : [...lines, { key, drinkName: drink.name, variantLabel: variant.label, price: variant.price, qty: 1 }]);
  }

  function removeOne(key: string) {
    if (count === 1) setBillOpen(false);
    setOrder((lines) => lines.map((line) => (line.key === key ? { ...line, qty: line.qty - 1 } : line)).filter((line) => line.qty > 0));
  }

  function openBill() {
    if (!preview) track("bill_opened");
    setBillOpen(true);
  }

  function restoreOrder({ order: lines, payment, sale }: NonNullable<typeof cleared>) {
    if (!preview) trackOrder("order_restored", lines, payment);
    if (sale) voidSale(slug, sale);
    setOrder(lines);
    setCleared(null);
  }

  function completeOrder(payment: Payment) {
    if (!preview) trackOrder("order_completed", order, payment);
    setCleared({ order, payment, sale: preview ? null : recordSale(slug, menu.revision, order, payment) });
    setOrder([]);
    setBillOpen(false);
  }

  return (
    <div className="calculator-theme calculator" style={themeVariables(menu.theme.background, menu.theme.accent) as CSSProperties}>
      <PageColor color={menu.theme.background} bottom="var(--bar-surface)" />
      <header className="calculator-header">
        <BarLogo config={menu} /><h1>{menu.displayName}</h1>
        {!preview && <button type="button" className="icon-button theme-muted" aria-label="Info" onClick={() => setInfoOpen(true)}><Icon name="info" size={22} /></button>}
      </header>
      {toolbar}
      {!online && <p role="status" className="calculator-notice"><Icon name="offline" size={22} />Kein Internet. Rechnen geht trotzdem.</p>}

      <MenuBoard categories={categories}>
        {(category) => (
          <>
            <h2 className="category-title">{category.name}</h2>
            {category.drinks.filter((drink) => drink.active).map((drink) => {
              const single = drink.variants.length === 1;
              return (
                <div key={drink.id} className="drink">
                  {!single && <strong className="drink-name">{drink.name}</strong>}
                  {!single && drink.note && <span className="drink-note">{drink.note}</span>}
                  {drink.variants.map((variant) => {
                    const key = `${drink.id}:${variant.id}`;
                    const quantity = quantities.get(key) ?? 0;
                    const label = [drink.name, formatSize(variant.label)].filter(Boolean).join(" ");
                    return (
                      <div key={variant.id} className="drink-row">
                        <button type="button" onClick={() => add(drink, variant)} aria-label={`${label} dazu, ${formatPrice(variant.price)}`} className="drink-info">
                          {single && <strong className="drink-name">{drink.name}</strong>}
                          {single && drink.note && <span className="drink-note">{drink.note}</span>}
                          {formatSize(variant.label) && <span className="drink-size">{variant.label}</span>}
                          <strong className="drink-price">{formatPrice(variant.price)}</strong>
                        </button>
                        {quantity > 0 && <>
                          <button type="button" onClick={() => removeOne(key)} aria-label={`${label} weniger`} className="step-button"><Icon name="minus" /></button>
                          <strong className="drink-quantity">{quantity}</strong>
                        </>}
                        <button type="button" onClick={() => add(drink, variant)} aria-label={`${label} mehr`} className={`step-button add ${quantity > 0 ? "active" : ""}`}><Icon name="plus" /></button>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </>
        )}
      </MenuBoard>

      {cleared && (
        <div role="status" className="undo-bar">
          <span>{PAID_LABELS[cleared.payment]}. Nächster Gast.</span>
          <button type="button" className="link-button" onClick={() => restoreOrder(cleared)}>Zurückholen</button>
        </div>
      )}
      <footer className="calculator-footer">
        {count > 0
          ? <button type="button" onClick={openBill} className="total-button"><span>{count === 1 ? "1 Getränk" : `${count} Getränke`}</span><strong aria-live="polite">CHF {formatPrice(total)}</strong></button>
          : <p>Tippe auf ein Getränk</p>}
      </footer>

      {billOpen && <Bill order={order} total={total} menu={menu} preview={preview} onTwintShown={() => { if (!preview) track("twint_code_shown"); }} onRemove={removeOne} onClose={() => setBillOpen(false)} onDone={completeOrder} />}
      {infoOpen && (
        <Sheet label="Info" onClose={() => setInfoOpen(false)}>
          <h2 className="sheet-title">Info</h2>
          <p>Wir werten aus, wie der Rechner genutzt wird, um ihn zu verbessern. Wer die Bar betreibt, sieht die Verkäufe.</p>
          {/* The link leads to the platform, because the address of a bar does not serve the privacy policy. */}
          <a href={`${platformOrigin()}/datenschutz`} target="_blank" rel="noreferrer" className="link-button -ml-2 justify-self-start">Datenschutz</a>
          <button type="button" className="secondary-button" onClick={() => { setInfoOpen(false); setFeedbackOpen(true); }}>Feedback geben</button>
          <button type="button" className="primary-button" onClick={() => setInfoOpen(false)}>Schliessen</button>
        </Sheet>
      )}
      {feedbackOpen && <FeedbackSheet onClose={() => setFeedbackOpen(false)} />}
      {staleOrder.length > 0 && (
        <Sheet label="Es gibt neue Preise" onClose={() => setStaleOrder([])}>
          <h2 className="sheet-title">Es gibt neue Preise</h2>
          <p>Die Bestellung ist jetzt leer. Bitte nochmals eintippen:</p>
          <ul className="text-lg leading-8 font-bold">{staleOrder.map((line) => <li key={line.key}>{line.qty} × {line.drinkName} {formatSize(line.variantLabel)}</li>)}</ul>
          <button type="button" className="primary-button" onClick={() => setStaleOrder([])}>Verstanden</button>
        </Sheet>
      )}
    </div>
  );
}

/** Values of the note and coin buttons in the bill, in Rappen. */
const CASH_VALUES = [10_000, 5_000, 2_000, 1_000, 500, 200, 100, 50];

type BillProps = {
  order: OrderLine[];
  /** Total in Rappen. */
  total: number;
  /** Decides what the bill offers. */
  menu: Menu;
  preview: boolean;
  /** Called when the TWINT code is shown to the guest. */
  onTwintShown: () => void;
  /** Removes one piece of the drink with this key. */
  onRemove: (key: string) => void;
  onClose: () => void;
  /** Called when the guest has paid. */
  onDone: (payment: Payment) => void;
};

/**
 * The bill for the current order.
 *
 * Tap the notes and coins the guest hands over, or type the amount. The bill then shows how much is
 * missing or how much change to give back. The owner can hide this and each way to pay.
 */
function Bill({ order, total, menu, preview, onTwintShown, onRemove, onClose, onDone }: BillProps) {
  const [given, setGiven] = useState("");
  const [twintOpen, setTwintOpen] = useState(false);
  const [guestViewOpen, setGuestViewOpen] = useState(false);
  const shows = visibleBillOptions(menu);
  const amount = parsePrice(given);
  const changeDue = Number.isNaN(amount) ? null : amount - total;
  const [status, message] = changeDue === null ? ["", "Der Gast gibt"]
    : changeDue < 0 ? ["missing", "Es fehlen noch"]
      : changeDue === 0 ? ["exact", "Passt genau"] : ["return", "Zurückgeben"];
  // The page of the guest shows the published menu, so it cannot show the order of a draft.
  const orderPath = twintOpen && !preview && menu.twintMode === "order" ? guestOrderPath(menu, order) : null;
  return (
    <Sheet label="Rechnung" onClose={onClose} variant="bill">
      <BottomEdge color="var(--bar-surface)" />
      <button type="button" className="bill-back" onClick={onClose}><Icon name="back" />Noch etwas dazu</button>
      <div className="bill-total"><span>CHF</span><strong className={total >= 100_000 ? "long" : ""}>{formatPrice(total)}</strong></div>
      <ul className="bill-lines">
        {order.map((line) => (
          <li key={line.key}>
            <strong className="w-10 text-xl">{line.qty} ×</strong>
            <span className="min-w-0 flex-1">{line.drinkName}{formatSize(line.variantLabel) && <span className="theme-muted block text-[15px]">{line.variantLabel}</span>}</span>
            <strong>{formatPrice(line.price * line.qty)}</strong>
            <button type="button" onClick={() => onRemove(line.key)} aria-label={`${line.drinkName} ${formatSize(line.variantLabel)} weniger`} className="step-button"><Icon name="minus" /></button>
          </li>
        ))}
      </ul>
      <div className="bill-footer">
        {shows.change && <>
          <p role="status" className={`bill-message ${status}`}><span>{message}</span>{changeDue ? <strong>{formatPrice(Math.abs(changeDue))}</strong> : changeDue === 0 && <Icon name="check" size={28} />}</p>
          <div className="money-grid">
            {CASH_VALUES.map((value) => <button key={value} type="button" aria-label={`${formatPrice(value)} Franken dazu`} onClick={() => setGiven(formatPrice((Number.isNaN(amount) ? 0 : amount) + value))} className="note-button">{value < 100 ? formatPrice(value) : value / 100}</button>)}
          </div>
          <div className="flex gap-2">
            <input inputMode="decimal" autoComplete="off" aria-label="Erhaltener Betrag" placeholder="Anderer Betrag" value={given} onChange={(event) => setGiven(event.target.value)} className="field-input note-input" />
            {given && <button type="button" onClick={() => setGiven("")} aria-label="Betrag löschen" className="step-button h-auto"><Icon name="close" /></button>}
          </div>
        </>}
        {shows.twint && <button type="button" className={`accent-button ${shows.cash || shows.card ? "outlined" : ""}`} onClick={() => { onTwintShown(); setTwintOpen(true); }}><Icon name="qr" />TWINT-Code zeigen</button>}
        {(shows.card || shows.cash) && (
          <div className="flex gap-2 *:flex-1">
            {shows.card && <button type="button" className={`accent-button ${shows.cash ? "outlined" : ""}`} onClick={() => onDone("card")}><Icon name="card" />Mit Karte bezahlt</button>}
            {shows.cash && <button type="button" className="accent-button" onClick={() => onDone("cash")}><Icon name="check" />Bar bezahlt</button>}
          </div>
        )}
      </div>
      {menu.twintCode && twintOpen && <TwintPayment twint={menu} orderUrl={orderPath && `${location.origin}${orderPath}`} total={total} onShowOrder={() => setGuestViewOpen(true)} onPaid={() => onDone("twint")} onClose={() => setTwintOpen(false)} />}
      {menu.twintCode && guestViewOpen && (
        <Sheet label="Ansicht des Gasts" onClose={() => setGuestViewOpen(false)} variant="page">
          <button type="button" className="bill-back" onClick={() => setGuestViewOpen(false)}><Icon name="back" />Zurück zum Test</button>
          <GuestOrder bar={menu} link={menu.twintCode} preview lines={order.map((line) => ({ name: line.drinkName, size: line.variantLabel, price: line.price, qty: line.qty }))} />
        </Sheet>
      )}
    </Sheet>
  );
}
