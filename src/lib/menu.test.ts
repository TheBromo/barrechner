import { describe, expect, it } from "vitest";
import type { ImportProposal } from "./bar-import";
import { checkedCategories, generalNotes, hasActiveDrink, move, pricesToCheck, sameContent } from "./menu";
import { emptyConfig, starterConfig } from "./seed";

const proposal: ImportProposal = {
  categories: [{
    id: "c", name: "Bier", emoji: "🍺", items: [
      { id: "a", name: "Lager", note: "", variants: [{ id: "a1", label: "3 dl", price: 500 }, { id: "a2", label: "5 dl", price: 700 }] },
      { id: "b", name: "IPA", note: "hell", variants: [{ id: "b1", label: "Standard", price: null }] },
    ],
  }],
  warnings: [
    { path: "categories.0.items.0.variants.1", message: "Lager: unscharf" },
    { path: "categories.0.items.1.variants.0", message: "IPA: Preis muss ergänzt werden." },
    { path: "", message: "Der Rand ist abgeschnitten." },
  ],
};

describe("menu", () => {
  it("asks only about missing and unsure prices", () => {
    expect(pricesToCheck(proposal)).toEqual([
      { drinkId: "a", variantId: "a2", reason: "unsure" },
      { drinkId: "b", variantId: "b1", reason: "missing" },
    ]);
    expect(pricesToCheck({ ...proposal, warnings: [{ path: "categories.0.items.0", message: "?" }] }).map((check) => check.variantId)).toEqual(["a1", "a2", "b1"]);
    expect(generalNotes(proposal)).toEqual(["Der Rand ist abgeschnitten."]);
  });

  it("takes over checked prices and leaves out the rest", () => {
    expect(checkedCategories(proposal, { a2: 750, b1: null })).toMatchObject([{ drinks: [{ id: "a", active: true, variants: [{ price: 500 }, { price: 750 }] }] }]);
    expect(checkedCategories(proposal, { b1: 800 })[0].drinks[1]).toMatchObject({ note: "hell", variants: [{ price: 800 }] });
    expect(checkedCategories(proposal, { a1: null, a2: null })).toEqual([]);
  });

  it("compares what the team sees, not version or key order", () => {
    const bar = starterConfig("Bar");
    const stored = JSON.parse(JSON.stringify({ ...bar, revision: 4, updatedAt: "später", theme: { accent: bar.theme.accent, background: bar.theme.background } }));
    expect(sameContent(bar, stored)).toBe(true);
    stored.categories[0].drinks[0].variants[0].price += 50;
    expect(sameContent(bar, stored)).toBe(false);
  });

  it("knows whether there is something to sell, and moves items", () => {
    expect(hasActiveDrink(emptyConfig("Leer"))).toBe(false);
    expect(hasActiveDrink(starterConfig())).toBe(true);
    expect(move([1, 2, 3], 2, 0)).toEqual([3, 1, 2]);
    expect(move([1, 2, 3], 0, 3)).toEqual([1, 2, 3]);
  });
});
