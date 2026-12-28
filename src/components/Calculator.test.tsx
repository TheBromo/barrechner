// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Calculator from "./Calculator";
import { encodeStoredOrder } from "@/lib/order-storage";
import { starterConfig } from "@/lib/seed";

describe("calculator icons", () => {
  it("renders configured emoji and legacy fallbacks", () => {
    const menu = starterConfig("Mondbar");
    menu.logoEmoji = "🌙";
    menu.categories[0].emoji = "🫗";
    menu.categories[1].emoji = "";

    const html = renderToStaticMarkup(<Calculator menu={menu} slug="mondbar" preview />);
    expect(html).toContain("🌙");
    expect(html).toContain("🫗");
    expect(html).toContain("🍹");
  });

  it("renders pictures before emoji when displaying malformed legacy data", () => {
    const menu = starterConfig();
    menu.logoUrl = "https://example.com/logo.webp";
    menu.logoEmoji = "🌙";
    menu.categories[0].image = "https://example.com/beer.webp";
    menu.categories[0].emoji = "🫗";

    const html = renderToStaticMarkup(<Calculator menu={menu} slug="bilderbar" preview />);
    expect(html).toContain("https://example.com/logo.webp");
    expect(html).toContain("https://example.com/beer.webp");
    expect(html).not.toContain("🌙");
    expect(html).not.toContain("🫗");
  });
});

describe("calculator", () => {
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
  beforeEach(() => localStorage.clear());
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it("adds up, works out the change and brings the last order back", () => {
    vi.useFakeTimers();
    render(<Calculator menu={starterConfig()} slug="bar" />);
    click("Lager 3 dl mehr"); click("Lager 3 dl mehr"); click("Weisswein 1 dl mehr");
    click(/3 Getränke/);
    click("20");
    expect(screen.getByText("Zurückgeben").nextSibling?.textContent).toBe("4.00");
    fireEvent.change(screen.getByLabelText("Anderer Betrag"), { target: { value: "10" } });
    expect(screen.getByText("Es fehlen noch").nextSibling?.textContent).toBe("6.00");
    click("Fertig, nächster Gast");
    click("Zurückholen");
    expect(screen.getByRole("button", { name: /3 Getränke/ }).textContent).toContain("CHF 16.00");
    click("Weisswein 1 dl weniger");
    click(/2 Getränke/);
    click("Fertig, nächster Gast");
    act(() => vi.advanceTimersByTime(8000));
    expect(screen.queryByText("Zurückholen")).toBeNull();
    expect(screen.getByText("Tippe auf ein Getränk")).toBeTruthy();
  });

  it("restores the order after a reload, but not one with old prices", () => {
    const line = { key: "lager:3dl", drinkName: "Lager", variantLabel: "3 dl", price: 400, qty: 2 };
    const menu = { ...starterConfig(), revision: 2 };
    localStorage.setItem("barrechner-order:bar", encodeStoredOrder(2, [line]));
    const { unmount } = render(<Calculator menu={menu} slug="bar" />);
    expect(screen.getByRole("button", { name: /2 Getränke/ })).toBeTruthy();
    unmount();
    localStorage.setItem("barrechner-order:bar", encodeStoredOrder(1, [line]));
    render(<Calculator menu={menu} slug="bar" />);
    expect(screen.getByRole("dialog", { name: "Es gibt neue Preise" }).textContent).toContain("2 × Lager 3 dl");
    expect(screen.queryByRole("button", { name: /Getränke$/ })).toBeNull();
  });
});
