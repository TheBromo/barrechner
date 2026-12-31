import type { OrderLine } from "./order-storage";

/** How the guest paid. */
export type Payment = "cash" | "card" | "twint";

/** A completed order on its way to the server. The server looks up names and prices in the published menu. */
export type OutgoingSale = {
  id: string;
  /** Version of the menu that the prices came from. */
  revision: number;
  byCard: boolean;
  /** Missing in sales that a device stored before TWINT was counted. */
  byTwint?: boolean;
  /** Time of the sale on the clock of the device, in milliseconds. */
  soldAt: number;
  /** The team brought the order back, so it must not count. */
  voided: boolean;
  lines: { key: string; qty: number }[];
};

export type SalesRequest = {
  /** Time on the clock of the device when it sends the request. The server uses it to correct a wrong clock. */
  sentAt: number;
  sales: OutgoingSale[];
};

/** Most sales in one request. */
export const SALES_PER_REQUEST = 20;
const RETRY_MS = 30_000;
const REQUEST_TIMEOUT_MS = 15_000;

const storageKey = (slug: string) => `barrechner-sales:${slug}`;
/** Used instead of the storage if that is full or blocked. */
const memory = new Map<string, OutgoingSale[]>();
const sending = new Set<string>();

function read(slug: string): OutgoingSale[] {
  const kept = memory.get(slug);
  if (kept) return kept;
  try {
    const sales: unknown = JSON.parse(localStorage.getItem(storageKey(slug)) ?? "[]");
    return Array.isArray(sales) ? sales : [];
  } catch {
    return [];
  }
}

function write(slug: string, sales: OutgoingSale[]) {
  try {
    if (sales.length) localStorage.setItem(storageKey(slug), JSON.stringify(sales));
    else localStorage.removeItem(storageKey(slug));
    memory.delete(slug);
  } catch {
    memory.set(slug, sales);
  }
}

function put(slug: string, sale: OutgoingSale) {
  write(slug, [...read(slug).filter((other) => other.id !== sale.id), sale]);
  void sendSales(slug);
}

/**
 * Saves a completed order on the device and sends it to the server as soon as there is a connection.
 *
 * @returns The sale. Pass it to {@link voidSale} if the team brings the order back.
 */
export function recordSale(slug: string, revision: number, order: OrderLine[], payment: Payment): OutgoingSale {
  const lines = order.map(({ key, qty }) => ({ key, qty }));
  const sale = { id: crypto.randomUUID(), revision, byCard: payment === "card", byTwint: payment === "twint", soldAt: Date.now(), voided: false, lines };
  put(slug, sale);
  return sale;
}

/** Takes a sale back, whether or not it has already been sent. */
export function voidSale(slug: string, sale: OutgoingSale) {
  put(slug, { ...sale, voided: true });
}

/** Sends the waiting sales. If that fails, they stay on the device until the next attempt. */
export async function sendSales(slug: string): Promise<void> {
  if (sending.has(slug)) return;
  sending.add(slug);
  try {
    for (let batch = read(slug).slice(0, SALES_PER_REQUEST); batch.length; batch = read(slug).slice(0, SALES_PER_REQUEST)) {
      const response = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sentAt: Date.now(), sales: batch } satisfies SalesRequest),
        // Lets the request finish if the team closes the page right after the last order.
        keepalive: true,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) return;
      // A sale that was voided in the meantime has to be sent again.
      const sent = new Map(batch.map((sale) => [sale.id, sale.voided]));
      write(slug, read(slug).filter((sale) => sent.get(sale.id) !== sale.voided));
    }
  } catch {
    // No connection. The sales are sent later.
  } finally {
    sending.delete(slug);
  }
}

/** Sends waiting sales now, when the connection returns and at regular intervals. Returns a function that stops this. */
export function startSendingSales(slug: string): () => void {
  const send = () => void sendSales(slug);
  send();
  window.addEventListener("online", send);
  const timer = setInterval(send, RETRY_MS);
  return () => { window.removeEventListener("online", send); clearInterval(timer); };
}
