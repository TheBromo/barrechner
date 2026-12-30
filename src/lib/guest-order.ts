import type { BarConfig } from "./types";

/** One line of an order as the guest sees it. The price is in Rappen and for one piece. */
export type GuestOrderLine = { name: string; size: string; price: number; qty: number };

/** Path of the page on which guests see their order, on the address of the bar. */
export const GUEST_ORDER_PATH = "/bestellung";

const MAX_LINES = 200;
const MAX_QUANTITY = 1000;

const allVariants = (config: Pick<BarConfig, "categories">) => config.categories.flatMap((category) => category.drinks)
  .flatMap((drink) => drink.variants.map((variant) => ({ key: `${drink.id}:${variant.id}`, name: drink.name, size: variant.label, price: variant.price })));

/**
 * Writes an order into the address of the guest's page.
 *
 * Drinks are given by their position in the published version of the menu. That keeps the QR code
 * small and leaves names and prices to the server.
 *
 * @returns Path and query, or `null` if a drink is not in the menu.
 */
export function guestOrderPath(config: Pick<BarConfig, "categories" | "revision">, order: { key: string; qty: number }[]): string | null {
  const positions = new Map(allVariants(config).map((variant, index) => [variant.key, index]));
  if (!order.length || order.some((line) => !positions.has(line.key))) return null;
  return `${GUEST_ORDER_PATH}?v=${config.revision}&o=${order.map((line) => `${positions.get(line.key)}x${line.qty}`).join("-")}`;
}

/**
 * Reads the order from the address of the guest's page. Anyone can change the address.
 *
 * @param config - The version of the menu that the address names.
 * @returns The lines, or `null` if they do not fit the menu.
 */
export function readGuestOrder(config: Pick<BarConfig, "categories">, text: string): GuestOrderLine[] | null {
  const variants = allVariants(config);
  const parts = text.split("-");
  if (parts.length > MAX_LINES) return null;
  const lines: GuestOrderLine[] = [];
  for (const part of parts) {
    const match = /^(\d{1,5})x(\d{1,4})$/.exec(part);
    const variant = match && variants[Number(match[1])];
    const qty = Number(match?.[2]);
    if (!variant || qty < 1 || qty > MAX_QUANTITY) return null;
    lines.push({ name: variant.name, size: variant.size, price: variant.price, qty });
  }
  return lines;
}
