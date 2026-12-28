import type { ImportProposal } from "./bar-import";
import type { BarConfig, Category } from "./types";

/**
 * Size label for a drink that comes in one size only.
 *
 * The import and the editor store it when no size is given. The interface hides it.
 */
export const DEFAULT_SIZE = "Standard";

/** Colour combinations the owner can choose from without mixing their own. */
export const COLOR_PAIRS = [
  { name: "Gold auf Schwarzgrün", background: "#101a17", accent: "#f3ba45" },
  { name: "Orange auf Blau", background: "#14213d", accent: "#ffb703" },
  { name: "Creme auf Weinrot", background: "#5a1020", accent: "#ffd9a0" },
  { name: "Koralle auf Petrol", background: "#0f3d3e", accent: "#ff9f7a" },
  { name: "Rot auf Creme", background: "#f7f2e7", accent: "#b3261e" },
  { name: "Blau auf Weiss", background: "#ffffff", accent: "#1d4ed8" },
] as const;

/**
 * Creates a random ID for a category, drink or variant.
 *
 * @param prefix - Kind of item, for example `"drink"`.
 * @returns The prefix followed by a random part, for example `"drink-3f2a91c0-7b1"`.
 */
export function createId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
}

/**
 * Moves one item to another position in a list.
 *
 * @returns A new list, or the same list if the item is already there or `to` is out of range.
 */
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from === to || to < 0 || to >= items.length) return items;
  const copy = [...items];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}

/** Compares two JSON values. Key order does not matter, because Postgres reorders the keys of stored JSON. */
function isDeepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const [left, right] = [a as Record<string, unknown>, b as Record<string, unknown>];
  return [...new Set([...Object.keys(left), ...Object.keys(right)])].every((key) => isDeepEqual(left[key], right[key]));
}

/**
 * Checks whether two versions of a bar look the same to the people using the calculator.
 *
 * The revision number and the date of the last change are ignored.
 */
export function hasSameContent(a: BarConfig, b: BarConfig): boolean {
  const undated = (config: BarConfig) => ({ ...config, revision: 0, updatedAt: "" });
  return isDeepEqual(undated(a), undated(b));
}

/**
 * Finds the prices of an import that the owner has to confirm.
 *
 * A price needs confirmation if it is missing or if the import reported a warning about it.
 * A warning about a drink applies to all its sizes.
 *
 * @returns The IDs of the affected variants, in menu order.
 */
export function findUncertainVariantIds(proposal: ImportProposal): string[] {
  return proposal.categories.flatMap((category, c) => category.items.flatMap((item, i) => item.variants.filter((variant, v) => {
    const itemPath = `categories.${c}.items.${i}`;
    const path = `${itemPath}.variants.${v}`;
    return variant.price === null || proposal.warnings.some((warning) => warning.path === itemPath || warning.path === path || warning.path.startsWith(`${path}.`));
  }).map((variant) => variant.id)));
}

/**
 * Builds the menu from an import and the owner's corrections.
 *
 * Variants without a price are left out, and so are drinks and categories that end up empty.
 *
 * @param prices - Corrected prices in Rappen by variant ID. `null` removes the variant.
 * Variants that are not listed keep the imported price.
 */
export function buildCategories(proposal: ImportProposal, prices: Record<string, number | null>): Category[] {
  return proposal.categories.map((category) => ({
    id: category.id,
    name: category.name,
    image: "",
    emoji: category.emoji,
    drinks: category.items.map((item) => ({
      id: item.id,
      name: item.name,
      ...(item.note ? { note: item.note } : {}),
      active: true,
      variants: item.variants.flatMap((variant) => {
        const price = variant.id in prices ? prices[variant.id] : variant.price;
        return price === null ? [] : [{ id: variant.id, label: variant.label, price }];
      }),
    })).filter((drink) => drink.variants.length > 0),
  })).filter((category) => category.drinks.length > 0);
}
