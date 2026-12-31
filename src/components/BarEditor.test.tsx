// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyConfig, starterConfig } from "@/lib/seed";
import type { BarConfig } from "@/lib/types";

const mocks = vi.hoisted(() => ({ save: vi.fn(), publish: vi.fn(), discard: vi.fn(), router: { push: vi.fn(), refresh: vi.fn() } }));
vi.mock("@/app/dashboard/actions", () => ({ saveDraftAction: mocks.save, publishBarAction: mocks.publish, discardDraftAction: mocks.discard, renameBarAction: vi.fn(), uploadAssetAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => mocks.router }));

const readQrCodes = vi.hoisted(() => vi.fn());
vi.mock("@/lib/twint", async (original) => ({ ...await original<typeof import("@/lib/twint")>(), readQrCodes }));

import BarEditor from "./BarEditor";

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const saved = (): BarConfig => JSON.parse(mocks.save.mock.calls.at(-1)![1]);
const open = (initial: BarConfig, published: BarConfig | null) => render(<BarEditor barId="bar-1" slug="bar" initial={initial} published={published} />);

describe("bar editor", () => {
  beforeEach(() => {
    [mocks.save, mocks.publish, mocks.discard].forEach((mock) => mock.mockReset().mockResolvedValue({ ok: true }));
    mocks.router.push.mockReset();
  });
  afterEach(cleanup);

  it("changes a price in the calculator, saves it and publishes it", async () => {
    const config = starterConfig("Bar");
    open(config, config);
    expect(screen.getByRole("link", { name: "Teilen" })).toBeTruthy();
    click("Lager ändern");
    type("Preis in Franken", "abc");
    expect((screen.getByRole("button", { name: "Preis eintippen" }) as HTMLButtonElement).disabled).toBe(true);
    type("Preis in Franken", "5,50");
    click("Speichern");
    await waitFor(() => expect(saved().categories[0].drinks[0].variants[0].price).toBe(550));
    fireEvent.click(await screen.findByRole("button", { name: "Änderungen veröffentlichen" }));
    await waitFor(() => expect(mocks.publish).toHaveBeenCalledWith("bar-1"));
  });

  it("adds drinks one after the other and moves them", async () => {
    open(emptyConfig("Bar"), null);
    click("Getränk zu Bier hinzufügen");
    type("Name", "Lager"); type("Preis in Franken", "5");
    click("Speichern und nächstes eintragen");
    type("Name", "IPA"); type("Preis in Franken", "8");
    click("Speichern");
    await waitFor(() => expect(saved().categories[0].drinks.map((drink) => drink.name)).toEqual(["Lager", "IPA"]));
    expect(saved().categories[0].drinks[0].variants[0].label).toBe("Standard");
    click("IPA ändern");
    click("Nach oben");
    click("Speichern");
    await waitFor(() => expect(saved().categories[0].drinks.map((drink) => drink.name)).toEqual(["IPA", "Lager"]));
    expect(screen.getByRole("button", { name: "Bar veröffentlichen" })).toBeTruthy();
  });

  it("keeps a change that could not be saved and tries again", async () => {
    const config = starterConfig("Bar");
    open(config, config);
    mocks.save.mockRejectedValueOnce(new Error("offline"));
    click("Lager ändern");
    type("Name", "Helles");
    click("Speichern");
    expect((await screen.findByRole("alert")).textContent).toContain("Keine Verbindung");
    click("Nochmals speichern");
    await screen.findByRole("button", { name: "Änderungen veröffentlichen" });
    expect(saved().categories[0].drinks[0].name).toBe("Helles");
  });

  it("lets the owner choose what the team sees in the bill", async () => {
    const config = { ...starterConfig("Bar"), twintCode: "https://example.com/twint" };
    open(config, config);
    click("Einstellungen"); click("Rechnung anpassen");
    const toggle = (name: RegExp) => fireEvent.click(screen.getByRole("switch", { name }));
    const preview = () => ["Mit Karte bezahlt", "Bar bezahlt", "TWINT-Code zeigen", "Der Gast gibt"].map((text) => screen.queryByText(text) !== null);
    expect(preview()).toEqual([true, true, true, true]);
    toggle(/^Karte/); toggle(/^Rückgeld/);
    expect(preview()).toEqual([false, true, true, false]);
    toggle(/^Rückgeld/); toggle(/^TWINT/); toggle(/^Bar/);
    expect(preview()).toEqual([false, false, false, false]);
    expect(screen.queryByRole("switch", { name: /^Rückgeld/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Mindestens eine Zahlungsart wählen" })).toHaveProperty("disabled", true);
    toggle(/^Bar/);
    click("Speichern");
    await waitFor(() => expect(saved().hiddenInBill).toEqual(["card", "twint"]));
    click("Einstellungen"); click("Rechnung anpassen"); toggle(/^Karte/); toggle(/^TWINT/);
    click("Speichern");
    await waitFor(() => expect(saved()).not.toHaveProperty("hiddenInBill"));
    expect(await screen.findByRole("link", { name: "Teilen" })).toBeTruthy();
  });

  it("adds a TWINT code from a picture and removes it again", async () => {
    const config = starterConfig("Bar");
    open(config, config);
    click("Einstellungen"); click("TWINT hinzufügen");
    const choose = () => fireEvent.change(screen.getByLabelText("Bild mit dem TWINT-Code"), { target: { files: [new File(["x"], "code.png", { type: "image/png" })] } });
    const id = `02:${"0a".repeat(16)}#${"1f".repeat(20)}#`;
    const flow = (name: RegExp) => screen.getByRole<HTMLInputElement>("radio", { name });
    readQrCodes.mockResolvedValueOnce([]).mockResolvedValueOnce(["a", "b"]).mockResolvedValueOnce([id]);
    choose();
    expect((await screen.findByRole("alert")).textContent).toContain("Kein Code gefunden");
    expect(screen.getByRole("button", { name: "Zuerst Code einrichten" })).toHaveProperty("disabled", true);
    expect(flow(/Nur Code zeigen/).disabled).toBe(true);
    choose();
    await screen.findByText(/verschiedene Codes/);
    choose();
    expect(await screen.findByText((_, element) => element?.tagName === "STRONG" && element.textContent?.trim() === "TWINT QR-Code-Sticker")).toBeTruthy();
    expect(flow(/Nur Code zeigen/)).toMatchObject({ disabled: false, checked: true });
    for (const name of [/Code mit Betrag.*keinen Betrag eintragen/, /Bestellung mit Trinkgeld.*keinen Betrag eintragen/]) expect(flow(name).disabled).toBe(true);
    expect(screen.getByRole("link", { name: "TWINT Zahlungslink" }).getAttribute("href")).toMatch(/^https:\/\/www\.twint\.ch\/.*\/zahlungslink\/$/);
    click("Speichern");
    await waitFor(() => expect(saved().twintCode).toBe(id));
    await screen.findByRole("button", { name: "Änderungen veröffentlichen" });
    expect(saved()).not.toHaveProperty("twintMode");
    click("Einstellungen"); click("TWINT ändern"); click("Ändern");
    type("Oder Zahlungslink einfügen", "https://example.com/pay");
    click("Link verwenden");
    expect(screen.getByRole("alert").textContent).toContain("Diesen Link kennen wir nicht");
    type("Oder Zahlungslink einfügen", "pay.raisenow.io/abcde");
    click("Link verwenden");
    expect(screen.getByText("RaiseNow")).toBeTruthy();
    fireEvent.click(flow(/Code mit Betrag/));
    expect(screen.getByText(/mit der Handykamera/)).toBeTruthy();
    click("Speichern");
    await waitFor(() => expect(saved()).toMatchObject({ twintCode: "https://pay.raisenow.io/abcde", twintMode: "amount" }));
    click("Einstellungen"); click("TWINT ändern");
    fireEvent.click(flow(/Bestellung mit Trinkgeld/));
    expect(screen.getByRole("img", { name: /gibt Trinkgeld und bezahlt/ }).getAttribute("src")).toBe("/twint/bestellung.svg");
    click("Speichern");
    await waitFor(() => expect(saved()).toMatchObject({ twintCode: "https://pay.raisenow.io/abcde", twintMode: "order" }));
    click("Einstellungen"); click("TWINT ändern"); click("TWINT entfernen");
    await waitFor(() => expect(saved()).not.toHaveProperty("twintCode"));
    expect(await screen.findByRole("link", { name: "Teilen" })).toBeTruthy();
  });

  it("discards changes back to the live version", async () => {
    const published = starterConfig("Live");
    const draft = starterConfig("Entwurf");
    open(draft, published);
    click("Verwerfen");
    fireEvent.click(screen.getAllByRole("button", { name: "Verwerfen" }).at(-1)!);
    await screen.findByText("Live", { selector: ".truncate" });
    expect(mocks.discard).toHaveBeenCalledWith("bar-1");
    expect(screen.getByRole("link", { name: "Teilen" })).toBeTruthy();
  });

  it("deletes a drink after asking, or only hides it", async () => {
    const config = starterConfig("Bar");
    open(config, config);
    click("Lager ändern"); click("Getränk löschen"); click("Nur ausblenden");
    await waitFor(() => expect(saved().categories[0].drinks[0].active).toBe(false));
    click("Lager ändern"); click("Getränk löschen"); click("Löschen");
    await waitFor(() => expect(saved().categories[0].drinks.map((drink) => drink.name)).toEqual(["Panaché"]));
  });
});
