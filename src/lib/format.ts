/**
 * Formats an amount in Rappen as francs with two decimals.
 *
 * @example
 * formatPrice(500); // "5.00"
 * formatPrice(123450); // "1’234.50"
 */
export function formatPrice(rappen: number): string {
  const francs = String(Math.floor(rappen / 100)).replace(/\B(?=(\d{3})+$)/g, "’");
  return `${francs}.${String(rappen % 100).padStart(2, "0")}`;
}

/** Parses admin price input ("5", "5.5", "5.50", "5,50") into Rappen; NaN when invalid. */
export function parsePrice(input: string): number {
  const normalized = input.trim().replace(",", ".").replace(/[’']/g, "");
  if (!/^\d+(\.\d{0,2})?$/.test(normalized)) return NaN;
  return Math.round(parseFloat(normalized) * 100);
}
