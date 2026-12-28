import type { ImportProposal } from "./bar-import";
import type { BarConfig, Category } from "./types";

/** The label the import gives a drink whose menu names no size. Not worth showing next to a single price. */
export const DEFAULT_SIZE = "Standard";

export const COLOR_PAIRS = [
  { name: "Gold auf Schwarzgrün", background: "#101a17", accent: "#f3ba45" },
  { name: "Orange auf Blau", background: "#14213d", accent: "#ffb703" },
  { name: "Creme auf Weinrot", background: "#5a1020", accent: "#ffd9a0" },
  { name: "Koralle auf Petrol", background: "#0f3d3e", accent: "#ff9f7a" },
  { name: "Rot auf Creme", background: "#f7f2e7", accent: "#b3261e" },
  { name: "Blau auf Weiss", background: "#ffffff", accent: "#1d4ed8" },
] as const;

export function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
}

export function move<T>(items: T[], from: number, to: number): T[] {
  if (from === to || to < 0 || to >= items.length) return items;
  const copy = [...items];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}

export function countDrinks(categories: Pick<Category, "drinks">[]): number {
  return categories.reduce((sum, category) => sum + category.drinks.length, 0);
}

export function hasActiveDrink(config: Pick<BarConfig, "categories">): boolean {
  return config.categories.some((category) => category.drinks.some((drink) => drink.active));
}

/** Key order is irrelevant: Postgres reorders the keys of stored JSON. */
function equal(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const [left, right] = [a as Record<string, unknown>, b as Record<string, unknown>];
  return [...new Set([...Object.keys(left), ...Object.keys(right)])].every((key) => equal(left[key], right[key]));
}

/** Whether volunteers would see the same calculator, ignoring version and date. */
export function sameContent(a: BarConfig, b: BarConfig): boolean {
  const content = ({ displayName, logoUrl, logoEmoji, theme, categories }: BarConfig) => ({ displayName, logoUrl: logoUrl || "", logoEmoji: logoEmoji || "", theme, categories: categories.map((category) => ({ ...category, image: category.image || "", emoji: category.emoji || "", drinks: category.drinks.map((drink) => ({ ...drink, note: drink.note || "" })) })) });
  return equal(content(a), content(b));
}

export type PriceCheck = { drinkId: string; variantId: string; reason: "missing" | "unsure" };

/** Every price the owner has to confirm, in menu order. A warning about a drink covers all its sizes. */
export function pricesToCheck(proposal: ImportProposal): PriceCheck[] {
  const warned = new Set(proposal.warnings.map((warning) => warning.path));
  return proposal.categories.flatMap((category, c) => category.items.flatMap((item, i) => item.variants.flatMap((variant, v): PriceCheck[] => {
    const itemPath = `categories.${c}.items.${i}`;
    if (variant.price === null) return [{ drinkId: item.id, variantId: variant.id, reason: "missing" }];
    const path = `${itemPath}.variants.${v}`;
    const unsure = warned.has(itemPath) || [...warned].some((warning) => warning === path || warning.startsWith(`${path}.`));
    return unsure ? [{ drinkId: item.id, variantId: variant.id, reason: "unsure" }] : [];
  })));
}

/** Notes of the import that belong to no single drink, such as an unreadable part of the page. */
export function generalNotes(proposal: ImportProposal): string[] {
  return proposal.warnings.filter((warning) => !/^categories\.\d+\.items\.\d+/.test(warning.path)).map((warning) => warning.message);
}

/** Turns the checked import into the menu. A price of null was left out by the owner. */
export function checkedCategories(proposal: ImportProposal, prices: Record<string, number | null>): Category[] {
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
