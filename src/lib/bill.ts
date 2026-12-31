import type { BarConfig } from "./types";

/** Parts of the bill that the owner can hide. `change` stands for the notes, the coins and the change to give back. */
export const BILL_OPTIONS = ["cash", "change", "card", "twint"] as const;
export type BillOption = (typeof BILL_OPTIONS)[number];

/**
 * Finds out what the bill offers to the team.
 *
 * TWINT needs a code, and the change needs cash. The team must always be able to complete an order, so
 * cash and card come back if no way to pay is left, for example after the owner removed the code.
 */
export function visibleBillOptions({ hiddenInBill = [], twintCode }: Pick<BarConfig, "hiddenInBill" | "twintCode">): Record<BillOption, boolean> {
  const shows = (option: BillOption) => !hiddenInBill.includes(option);
  const twint = Boolean(twintCode) && shows("twint");
  const none = !shows("cash") && !shows("card") && !twint;
  const cash = shows("cash") || none;
  return { cash, change: cash && shows("change"), card: shows("card") || none, twint };
}
