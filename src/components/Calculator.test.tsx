// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { renderSVG } from "uqr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Calculator from "./Calculator";
import { encodeStoredOrder } from "@/lib/order-storage";
import { starterConfig } from "@/lib/seed";
import type { Menu } from "@/lib/types";
import { track, trackOrder } from "@/lib/analytics";
import { recordSale, voidSale } from "@/lib/sales-outbox";

vi.mock("@/lib/analytics", () => ({ track: vi.fn(), trackOrder: vi.fn() }));
vi.mock("@/lib/sales-outbox", () => ({ recordSale: vi.fn(() => ({ id: "sale" })), voidSale: vi.fn(), startSendingSales: vi.fn() }));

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

  it("links to the privacy policy on the platform, because the bar's own address does not serve it", () => {
    render(<Calculator menu={starterConfig()} slug="bar" />);
    expect(screen.queryByRole("link")).toBeNull();
    click("Info");
    const link = screen.getByRole("link", { name: "Datenschutz" });
    expect(link.getAttribute("href")).toBe("https://barrechner.ch/datenschutz");
    expect(link.getAttribute("target")).toBe("_blank");
  });

  it("sends feedback from the info panel and keeps the text if that fails", async () => {
    const request = vi.fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(Response.json({ error: "Zu viele Versuche." }, { status: 400 }))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    vi.stubGlobal("fetch", request);
    render(<Calculator menu={starterConfig()} slug="bar" />);
    click("Info");
    click("Feedback geben");
    expect(screen.queryByRole("dialog", { name: "Info" })).toBeNull();
    expect(screen.getByRole("button", { name: "Senden" })).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Mehr Farben" } });
    click("Senden");
    await vi.waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Keine Verbindung. Bitte versuche es erneut."));
    click("Senden");
    await vi.waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Zu viele Versuche."));
    expect(screen.getByRole("textbox")).toHaveProperty("value", "Mehr Farben");
    click("Senden");
    await vi.waitFor(() => expect(screen.getByText(/Danke/)).toBeTruthy());
    expect(request).toHaveBeenLastCalledWith("/api/feedback", expect.objectContaining({ body: JSON.stringify({ message: "Mehr Farben" }) }));
    vi.unstubAllGlobals();
  });

  it("keeps working if the browser cannot store it for offline use", async () => {
    vi.stubGlobal("navigator", { onLine: true, serviceWorker: { register: () => Promise.reject(new TypeError("Failed to register a ServiceWorker")) } });
    render(<Calculator menu={starterConfig()} slug="bar" />);
    await vi.waitFor(() => expect(track).toHaveBeenCalledWith("offline_setup_failed", { reason: "TypeError" }));
    click(/^Lager.*mehr$/);
    expect(screen.getByRole("button", { name: /1 Getränk/ })).toBeTruthy();
    vi.unstubAllGlobals();
  });

  it("adds up, works out the change and brings the last order back", () => {
    vi.useFakeTimers();
    render(<Calculator menu={starterConfig()} slug="bar" />);
    click("Lager 3 dl mehr"); click("Lager 3 dl mehr"); click("Weisswein 1 dl mehr");
    click(/3 Getränke/);
    const message = () => screen.getByRole("status");
    click("10.00 Franken dazu");
    expect([message().textContent, message().className]).toEqual(["Es fehlen noch6.00", "bill-message missing"]);
    click("5.00 Franken dazu"); click("0.50 Franken dazu"); click("0.50 Franken dazu");
    expect([message().textContent, message().className]).toEqual(["Passt genau", "bill-message exact"]);
    click("2.00 Franken dazu");
    expect([message().textContent, message().className]).toEqual(["Zurückgeben2.00", "bill-message return"]);
    click("Betrag löschen");
    expect(message().textContent).toBe("Der Gast gibt");
    fireEvent.change(screen.getByLabelText("Erhaltener Betrag"), { target: { value: "20" } });
    expect(message().textContent).toBe("Zurückgeben4.00");
    click("Mit Karte bezahlt");
    expect(screen.getByText("Mit Karte bezahlt. Nächster Gast.")).toBeTruthy();
    click("Zurückholen");
    expect(screen.getByRole("button", { name: /3 Getränke/ }).textContent).toContain("CHF 16.00");
    click("Weisswein 1 dl weniger");
    click(/2 Getränke/);
    click("Bar bezahlt");
    act(() => vi.advanceTimersByTime(8000));
    expect(screen.queryByText("Zurückholen")).toBeNull();
    expect(screen.getByText("Tippe auf ein Getränk")).toBeTruthy();
    expect(vi.mocked(trackOrder).mock.calls.map(([event, lines, payment]) => [event, lines.length, payment]))
      .toEqual([["order_completed", 2, "card"], ["order_restored", 2, "card"], ["order_completed", 1, "cash"]]);
    expect(vi.mocked(recordSale).mock.calls.map(([slug, , lines, payment]) => [slug, lines.length, payment])).toEqual([["bar", 2, "card"], ["bar", 1, "cash"]]);
    expect(vi.mocked(voidSale).mock.calls).toEqual([["bar", { id: "sale" }]]);
  });

  it("shows only what the owner chose for the bill", () => {
    const bill = (hiddenInBill: Menu["hiddenInBill"]) => {
      cleanup(); localStorage.clear();
      render(<Calculator menu={{ ...starterConfig(), twintCode: "https://example.com/twint", hiddenInBill }} slug="bar" />);
      click("Lager 3 dl mehr"); click(/1 Getränk/);
      return ["Mit Karte bezahlt", "Bar bezahlt", "TWINT-Code zeigen", "20.00 Franken dazu"].map((name) => screen.queryByRole("button", { name }) !== null);
    };
    expect(bill(undefined)).toEqual([true, true, true, true]);
    expect(bill(["change"])).toEqual([true, true, true, false]);
    expect(bill(["cash", "card"])).toEqual([false, false, true, false]);
    expect(screen.queryByLabelText("Erhaltener Betrag")).toBeNull();
  });

  it("shows the TWINT code only if the bar has one, and records the payment", () => {
    vi.mocked(recordSale).mockClear();
    const { unmount } = render(<Calculator menu={starterConfig()} slug="bar" />);
    click("Lager 3 dl mehr"); click(/1 Getränk/);
    expect(screen.queryByRole("button", { name: "TWINT-Code zeigen" })).toBeNull();
    unmount();
    localStorage.clear();
    render(<Calculator menu={{ ...starterConfig(), twintCode: "https://example.com/twint" }} slug="bar" />);
    click("Lager 3 dl mehr"); click(/1 Getränk/); click("TWINT-Code zeigen");
    const dialog = screen.getByRole("dialog", { name: "Mit TWINT bezahlen" });
    expect(dialog.textContent).toContain("CHF 5.00");
    expect(screen.getByRole("img", { name: "TWINT-Code" }).querySelector("svg")).toBeTruthy();
    click("Zurück");
    expect(screen.getByRole("dialog", { name: "Rechnung" })).toBeTruthy();
    click("TWINT-Code zeigen"); click("Mit TWINT bezahlt");
    expect(screen.getByText("Mit TWINT bezahlt. Nächster Gast.")).toBeTruthy();
    expect(vi.mocked(recordSale).mock.calls.map((call) => call[3])).toEqual(["twint"]);
  });

  it("puts the total of each order into the code if the bar turned that on", () => {
    render(<Calculator menu={{ ...starterConfig(), twintCode: "https://go.twint.ch/1/e/tw?tw=acq.abc_DE-1.", twintMode: "amount" }} slug="bar" />);
    const code = () => screen.getByRole("img", { name: "TWINT-Code" }).querySelector("path")!.getAttribute("d")!;
    click("Lager 3 dl mehr"); click(/1 Getränk/); click("TWINT-Code zeigen");
    expect(screen.getByText("Mit der TWINT-App scannen")).toBeTruthy();
    expect(renderSVG("https://go.twint.ch/1/e/tw?tw=acq.abc_DE-1.&amount=5.00", { border: 2, ecc: "M" }).includes(code())).toBe(true);
    const first = code();
    click("Zurück"); click("Noch etwas dazu"); click("Lager 3 dl mehr"); click(/2 Getränke/); click("TWINT-Code zeigen");
    expect(code()).not.toBe(first);
  });

  it("gives the guest a page with the order, and shows it to an owner who tries out a draft", () => {
    const menu = { ...starterConfig(), revision: 3, twintCode: "https://pay.raisenow.io/abcde", twintMode: "order" as const };
    const { unmount } = render(<Calculator menu={menu} slug="bar" />);
    click("Weisswein 1 dl mehr"); click(/1 Getränk/); click("TWINT-Code zeigen");
    const path = screen.getByRole("img", { name: "TWINT-Code" }).querySelector("path")!.getAttribute("d")!;
    expect(renderSVG(`${location.origin}/bestellung?v=3&o=2x1`, { border: 2, ecc: "M" })).toContain(path);
    unmount();
    render(<Calculator menu={menu} slug="bar" preview />);
    click("Weisswein 1 dl mehr"); click(/1 Getränk/); click("TWINT-Code zeigen");
    expect(screen.queryByRole("img", { name: "TWINT-Code" })).toBeNull();
    click("So sieht es der Gast");
    expect(screen.getByRole("link", { name: "Mit TWINT bezahlen" }).getAttribute("href")).toContain("amount.values=6.00");
  });

  it("does not record sales while the owner tries out a draft", () => {
    vi.mocked(recordSale).mockClear();
    render(<Calculator menu={starterConfig()} slug="bar" preview />);
    click("Lager 3 dl mehr"); click(/1 Getränk/); click("Bar bezahlt");
    expect(recordSale).not.toHaveBeenCalled();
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
