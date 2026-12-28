export type OrderLine = {
  key: string;
  drinkName: string;
  variantLabel: string;
  price: number;
  qty: number;
};

type StoredOrder = { revision: number; lines: OrderLine[] };

/**
 * Reads an order that was saved on the device.
 *
 * Invalid data counts as an empty order.
 *
 * @param raw - The saved text, or `null` if nothing was saved.
 * @param revision - Revision of the menu that is shown now.
 * @returns The order in `lines` if it belongs to this revision. An order from another revision is
 * returned in `stale` instead. Its prices may be outdated, so it has to be entered again.
 */
export function decodeStoredOrder(raw: string | null, revision: number): { lines: OrderLine[]; stale: OrderLine[] } {
  if (!raw) return { lines: [], stale: [] };
  try {
    const parsed = JSON.parse(raw) as StoredOrder;
    if (!parsed || !Array.isArray(parsed.lines)) return { lines: [], stale: [] };
    const lines = parsed.lines.filter((line) =>
      typeof line.key === "string" &&
      typeof line.drinkName === "string" &&
      typeof line.variantLabel === "string" &&
      Number.isFinite(line.price) &&
      line.price >= 0 &&
      Number.isInteger(line.qty) &&
      line.qty > 0
    );
    return parsed.revision === revision ? { lines, stale: [] } : { lines: [], stale: lines };
  } catch {
    return { lines: [], stale: [] };
  }
}

export function encodeStoredOrder(revision: number, lines: OrderLine[]): string {
  return JSON.stringify({ revision, lines } satisfies StoredOrder);
}
