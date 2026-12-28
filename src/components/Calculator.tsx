"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import type { Drink, Menu, Variant } from "@/lib/types";
import { formatPrice, parsePrice } from "@/lib/format";
import { DEFAULT_SIZE } from "@/lib/menu";
import { themeVariables } from "@/lib/theme";
import { decodeStoredOrder, encodeStoredOrder, type OrderLine } from "@/lib/order-storage";
import MenuBoard, { BarLogo } from "./MenuBoard";
import { Icon, Sheet } from "./ui";

const UNDO_MS = 7000;

function subscribeToConnection(notify: () => void) {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => { window.removeEventListener("online", notify); window.removeEventListener("offline", notify); };
}

const sizeText = (label: string) => (label === DEFAULT_SIZE ? "" : label);

/** `preview` keeps orders off the device and skips the offline cache; the editor uses it to try a draft. */
export default function Calculator({ menu, slug, preview = false, toolbar }: { menu: Menu; slug: string; preview?: boolean; toolbar?: ReactNode }) {
  const storageKey = `barrechner-order:${slug}`;
  const categories = menu.categories.filter((category) => category.drinks.some((drink) => drink.active));
  const [order, setOrder] = useState<OrderLine[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [staleOrder, setStaleOrder] = useState<OrderLine[]>([]);
  const [cleared, setCleared] = useState<OrderLine[] | null>(null);
  const [paidByCard, setPaidByCard] = useState(false);
  const [billOpen, setBillOpen] = useState(false);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const online = useSyncExternalStore(subscribeToConnection, () => navigator.onLine, () => true);

  // Restore a half-finished order after a reload or phone lock. This must run after hydration,
  // because the server renders without localStorage.
  useEffect(() => {
    if (preview) return;
    const stored = decodeStoredOrder(localStorage.getItem(storageKey), menu.revision);
    if (stored.stale.length) localStorage.removeItem(storageKey);
    /* eslint-disable react-hooks/set-state-in-effect -- localStorage is an external system and must hydrate after mount. */
    setOrder(stored.lines);
    setStaleOrder(stored.stale);
    setLoaded(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [menu.revision, preview, storageKey]);
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(storageKey, encodeStoredOrder(menu.revision, order));
    } catch {
      // Storage full or blocked: the order just won't survive a reload.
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
      })();
    }
  }, [menu.categories, menu.logoUrl, preview]);
  useEffect(() => () => { if (undoTimer.current) clearTimeout(undoTimer.current); }, []);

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

  function nextGuest(byCard: boolean) {
    setPaidByCard(byCard);
    setCleared(order);
    setOrder([]);
    setBillOpen(false);
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => setCleared(null), UNDO_MS);
  }

  return (
    <div className="calculator-theme calculator" style={themeVariables(menu.theme.background, menu.theme.accent) as CSSProperties}>
      <header className="calculator-header"><BarLogo config={menu} /><h1>{menu.displayName}</h1></header>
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
                    const label = [drink.name, sizeText(variant.label)].filter(Boolean).join(" ");
                    return (
                      <div key={variant.id} className="drink-row">
                        <button type="button" onClick={() => add(drink, variant)} aria-label={`${label} dazu, ${formatPrice(variant.price)}`} className="drink-info">
                          {single && <strong className="drink-name">{drink.name}</strong>}
                          {single && drink.note && <span className="drink-note">{drink.note}</span>}
                          {sizeText(variant.label) && <span className="drink-size">{variant.label}</span>}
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
          <span>{paidByCard ? "Mit Karte bezahlt" : "Bar bezahlt"}. Nächster Gast.</span>
          <button type="button" className="link-button" onClick={() => { setOrder(cleared); setCleared(null); }}>Zurückholen</button>
        </div>
      )}
      <footer className="calculator-footer">
        {count > 0
          ? <button type="button" onClick={() => setBillOpen(true)} className="total-button"><span>{count === 1 ? "1 Getränk" : `${count} Getränke`}</span><strong aria-live="polite">CHF {formatPrice(total)}</strong></button>
          : <p>Tippe auf ein Getränk</p>}
      </footer>

      {billOpen && <Bill order={order} total={total} onRemove={removeOne} onClose={() => setBillOpen(false)} onDone={nextGuest} />}
      {staleOrder.length > 0 && (
        <Sheet label="Es gibt neue Preise" onClose={() => setStaleOrder([])}>
          <h2 className="sheet-title">Es gibt neue Preise</h2>
          <p>Die Bestellung ist jetzt leer. Bitte nochmals eintippen:</p>
          <ul className="text-lg leading-8 font-bold">{staleOrder.map((line) => <li key={line.key}>{line.qty} × {line.drinkName} {sizeText(line.variantLabel)}</li>)}</ul>
          <button type="button" className="primary-button" onClick={() => setStaleOrder([])}>Verstanden</button>
        </Sheet>
      )}
    </div>
  );
}

/** Swiss notes and coins in Rappen, as they are handed over at a bar. */
const MONEY = [10_000, 5_000, 2_000, 1_000, 500, 200, 100, 50];

function Bill({ order, total, onRemove, onClose, onDone }: { order: OrderLine[]; total: number; onRemove: (key: string) => void; onClose: () => void; onDone: (byCard: boolean) => void }) {
  const [given, setGiven] = useState("");
  const amount = parsePrice(given);
  const change = Number.isNaN(amount) ? null : amount - total;
  const [state, message] = change === null ? ["", "Der Gast gibt"]
    : change < 0 ? ["missing", "Es fehlen noch"]
      : change === 0 ? ["exact", "Passt genau"] : ["return", "Zurückgeben"];
  return (
    <Sheet label="Rechnung" onClose={onClose} look="bill">
      <button type="button" className="bill-back" onClick={onClose}><Icon name="back" />Noch etwas dazu</button>
      <div className="bill-total"><span>CHF</span><strong className={total >= 100_000 ? "long" : ""}>{formatPrice(total)}</strong></div>
      <ul className="bill-lines">
        {order.map((line) => (
          <li key={line.key}>
            <strong className="w-10 text-xl">{line.qty} ×</strong>
            <span className="min-w-0 flex-1">{line.drinkName}{sizeText(line.variantLabel) && <span className="theme-muted block text-[15px]">{line.variantLabel}</span>}</span>
            <strong>{formatPrice(line.price * line.qty)}</strong>
            <button type="button" onClick={() => onRemove(line.key)} aria-label={`${line.drinkName} ${sizeText(line.variantLabel)} weniger`} className="step-button"><Icon name="minus" /></button>
          </li>
        ))}
      </ul>
      <div className="bill-footer">
        <p role="status" className={`bill-message ${state}`}><span>{message}</span>{change ? <strong>{formatPrice(Math.abs(change))}</strong> : change === 0 && <Icon name="check" size={28} />}</p>
        <div className="money-grid">
          {MONEY.map((value) => <button key={value} type="button" aria-label={`${formatPrice(value)} Franken dazu`} onClick={() => setGiven(formatPrice((Number.isNaN(amount) ? 0 : amount) + value))} className="note-button">{value < 100 ? formatPrice(value) : value / 100}</button>)}
        </div>
        <div className="flex gap-2">
          <input inputMode="decimal" autoComplete="off" aria-label="Erhaltener Betrag" placeholder="Anderer Betrag" value={given} onChange={(event) => setGiven(event.target.value)} className="field-input note-input" />
          {given && <button type="button" onClick={() => setGiven("")} aria-label="Betrag löschen" className="step-button h-auto"><Icon name="close" /></button>}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="accent-button outlined" onClick={() => onDone(true)}><Icon name="card" />Mit Karte bezahlt</button>
          <button type="button" className="accent-button" onClick={() => onDone(false)}><Icon name="check" />Bar bezahlt</button>
        </div>
      </div>
    </Sheet>
  );
}
