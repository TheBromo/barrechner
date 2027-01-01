"use client";

import { useEffect, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { track, trackOrder } from "@/lib/analytics";
import type { Drink, Menu, Variant } from "@/lib/types";
import { formatPrice } from "@/lib/format";
import { DEFAULT_SIZE } from "@/lib/menu";
import { themeVariables } from "@/lib/theme";
import { platformOrigin } from "@/lib/urls";
import { decodeStoredOrder, encodeStoredOrder, type OrderLine } from "@/lib/order-storage";
import { recordSale, startSendingSales, voidSale, type OutgoingSale, type Payment } from "@/lib/sales-outbox";
import { calculatorTexts } from "@/lib/wording";
import BillFooter from "./BillFooter";
import FeedbackSheet from "./FeedbackSheet";
import MenuBoard, { BarLogo } from "./MenuBoard";
import PageColor, { BottomEdge } from "./PageColor";
import { TwintPayment } from "./TwintCode";
import { Icon, Sheet } from "./ui";

/** How long a finished order can be brought back, in milliseconds. */
const UNDO_TIMEOUT_MS = 7000;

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
  const texts = calculatorTexts(menu.wording);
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
    <div lang={texts.lang} className="calculator-theme calculator" style={themeVariables(menu.theme.background, menu.theme.accent) as CSSProperties}>
      <PageColor color={menu.theme.background} bottom="var(--bar-surface)" />
      <header className="calculator-header">
        <BarLogo config={menu} /><h1>{menu.displayName}</h1>
        {!preview && <button type="button" className="icon-button theme-muted" aria-label="Info" onClick={() => setInfoOpen(true)}><Icon name="info" size={22} /></button>}
      </header>
      {toolbar}
      {!online && <p role="status" className="calculator-notice"><Icon name="offline" size={22} />{texts.offline}</p>}

      <MenuBoard categories={categories} label={texts.categories}>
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
                        <button type="button" onClick={() => add(drink, variant)} aria-label={texts.add(label, formatPrice(variant.price))} className="drink-info">
                          {single && <strong className="drink-name">{drink.name}</strong>}
                          {single && drink.note && <span className="drink-note">{drink.note}</span>}
                          {formatSize(variant.label) && <span className="drink-size">{variant.label}</span>}
                          <strong className="drink-price">{formatPrice(variant.price)}</strong>
                        </button>
                        {quantity > 0 && <>
                          <button type="button" onClick={() => removeOne(key)} aria-label={texts.less(label)} className="step-button"><Icon name="minus" /></button>
                          <strong className="drink-quantity">{quantity}</strong>
                        </>}
                        <button type="button" onClick={() => add(drink, variant)} aria-label={texts.more(label)} className={`step-button add ${quantity > 0 ? "active" : ""}`}><Icon name="plus" /></button>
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
          <span>{texts.paid[cleared.payment]}. {texts.nextGuest}</span>
          <button type="button" className="link-button" onClick={() => restoreOrder(cleared)}>{texts.undo}</button>
        </div>
      )}
      <footer className="calculator-footer">
        {count > 0
          ? <button type="button" onClick={openBill} className="total-button"><span>{texts.drinks(count)}</span><strong aria-live="polite">CHF {formatPrice(total)}</strong></button>
          : <p>{texts.empty}</p>}
      </footer>

      {billOpen && <Bill order={order} total={total} menu={menu} onTwintShown={() => { if (!preview) track("twint_code_shown"); }} onRemove={removeOne} onClose={() => setBillOpen(false)} onDone={completeOrder} />}
      {infoOpen && (
        <Sheet label="Info" onClose={() => setInfoOpen(false)}>
          <h2 className="sheet-title">Info</h2>
          <p>{texts.info}</p>
          {/* The link leads to the platform, because the address of a bar does not serve the privacy policy. */}
          <a href={`${platformOrigin()}/datenschutz`} target="_blank" rel="noreferrer" className="link-button -ml-2 justify-self-start">{texts.privacy}</a>
          <button type="button" className="secondary-button" onClick={() => { setInfoOpen(false); setFeedbackOpen(true); }}>{texts.feedback.open}</button>
          <button type="button" className="primary-button" onClick={() => setInfoOpen(false)}>{texts.close}</button>
        </Sheet>
      )}
      {feedbackOpen && <FeedbackSheet texts={texts} onClose={() => setFeedbackOpen(false)} />}
      {staleOrder.length > 0 && (
        <Sheet label={texts.newPrices.title} onClose={() => setStaleOrder([])}>
          <h2 className="sheet-title">{texts.newPrices.title}</h2>
          <p>{texts.newPrices.text}</p>
          <ul className="text-lg leading-8 font-bold">{staleOrder.map((line) => <li key={line.key}>{line.qty} × {line.drinkName} {formatSize(line.variantLabel)}</li>)}</ul>
          <button type="button" className="primary-button" onClick={() => setStaleOrder([])}>{texts.newPrices.confirm}</button>
        </Sheet>
      )}
    </div>
  );
}

type BillProps = {
  order: OrderLine[];
  /** Total in Rappen. */
  total: number;
  /** Decides what the bill offers and how it is worded. */
  menu: Menu;
  /** Called when the TWINT code is shown to the guest. */
  onTwintShown: () => void;
  /** Removes one piece of the drink with this key. */
  onRemove: (key: string) => void;
  onClose: () => void;
  /** Called when the guest has paid. */
  onDone: (payment: Payment) => void;
};

/** The bill for the current order. */
function Bill({ order, total, menu, onTwintShown, onRemove, onClose, onDone }: BillProps) {
  const texts = calculatorTexts(menu.wording);
  const [twintOpen, setTwintOpen] = useState(false);
  return (
    <Sheet label={texts.bill} onClose={onClose} variant="bill">
      <BottomEdge color="var(--bar-surface)" />
      <button type="button" className="bill-back" onClick={onClose}><Icon name="back" />{texts.backToMenu}</button>
      <div className="bill-total"><span>CHF</span><strong className={total >= 100_000 ? "long" : ""}>{formatPrice(total)}</strong></div>
      <ul className="bill-lines">
        {order.map((line) => (
          <li key={line.key}>
            <strong className="w-10 text-xl">{line.qty} ×</strong>
            <span className="min-w-0 flex-1">{line.drinkName}{formatSize(line.variantLabel) && <span className="theme-muted block text-[15px]">{line.variantLabel}</span>}</span>
            <strong>{formatPrice(line.price * line.qty)}</strong>
            <button type="button" onClick={() => onRemove(line.key)} aria-label={texts.less(`${line.drinkName} ${formatSize(line.variantLabel)}`)} className="step-button"><Icon name="minus" /></button>
          </li>
        ))}
      </ul>
      <BillFooter menu={menu} total={total} onDone={onDone} onShowTwint={() => { onTwintShown(); setTwintOpen(true); }} />
      {menu.twintCode && twintOpen && <TwintPayment code={menu.twintCode} total={total} texts={texts} onPaid={() => onDone("twint")} onClose={() => setTwintOpen(false)} />}
    </Sheet>
  );
}
