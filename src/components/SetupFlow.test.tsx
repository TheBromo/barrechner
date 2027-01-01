// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  authenticate: vi.fn(), startBar: vi.fn(), name: vi.fn(), prepare: vi.fn(), cancel: vi.fn(), save: vi.fn(), publish: vi.fn(), fetch: vi.fn(),
  router: { push: vi.fn(), replace: vi.fn() },
}));
vi.mock("@/app/auth/actions", () => ({ authenticateAction: mocks.authenticate }));
vi.mock("@/app/dashboard/actions", () => ({
  startBarAction: mocks.startBar, nameBarAction: mocks.name, prepareBarImportAction: mocks.prepare,
  cancelBarImportAction: mocks.cancel, saveDraftAction: mocks.save, publishBarAction: mocks.publish,
}));
vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react");
  // Next keeps useSearchParams in step with the native history.
  const listeners = new Set<() => void>();
  for (const method of ["pushState", "replaceState"] as const) {
    const original = history[method].bind(history);
    history[method] = (...args) => { original(...args); listeners.forEach((notify) => notify()); };
  }
  addEventListener("popstate", () => listeners.forEach((notify) => notify()));
  return {
    useRouter: () => mocks.router,
    useSearchParams: () => new URLSearchParams(useSyncExternalStore((notify) => { listeners.add(notify); return () => listeners.delete(notify); }, () => location.search)),
  };
});

import SetupFlow from "./SetupFlow";

const photo = new File(["x"], "karte.jpg", { type: "image/jpeg" });
const pick = (container: HTMLElement, ...files: File[]) => fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const proposal = {
  categories: [{ id: "cat", name: "Bier", emoji: "🍺", items: [
    { id: "d1", name: "Lager", note: "", variants: [{ id: "v1", label: "3 dl", price: 500 }] },
    { id: "d2", name: "IPA", note: "", variants: [{ id: "v2", label: "Standard", price: null }] },
  ] }],
  warnings: [],
};
let finishReading: (body: object) => void;

describe("setup flow", () => {
  beforeEach(() => {
    history.replaceState(null, "", "/");
    Object.values(mocks).forEach((mock) => { if (typeof mock === "function") mock.mockReset().mockResolvedValue({ ok: true }); });
    mocks.router.push.mockReset(); mocks.router.replace.mockReset();
    mocks.startBar.mockResolvedValue({ ok: true, barId: "bar-1" });
    mocks.prepare.mockImplementation(async (_bar: string, files: object[]) => ({ ok: true, uploads: files.map((_, index) => ({ importId: `import-${index + 1}`, uploadUrl: `https://storage.test/${index + 1}` })) }));
    mocks.fetch.mockImplementation((url: string) => {
      if (url.startsWith("/api/slug-availability")) return Promise.resolve(Response.json({ available: true }));
      if (url === "/api/menu-import") return new Promise((resolve) => { finishReading = (body) => resolve(Response.json(body)); });
      return Promise.resolve(new Response(null, { status: 200 }));
    });
    vi.stubGlobal("fetch", mocks.fetch);
    vi.stubGlobal("scrollTo", vi.fn());
    // jsdom has no object URLs.
    URL.createObjectURL = () => "blob:photo";
    URL.revokeObjectURL = () => {};
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it("goes from the photo over the account to a live bar", async () => {
    const { container } = render(<SetupFlow signedIn={false} landing />);
    pick(container, photo);
    await screen.findByRole("heading", { name: "Ist das die ganze Karte?" });
    click("Weiter");
    await screen.findByRole("heading", { name: "Konto erstellen" });
    expect(screen.getByText("karte.jpg")).toBeTruthy();
    expect(mocks.prepare).not.toHaveBeenCalled();
    // The chosen file would be lost if the texts replaced this page.
    for (const name of ["AGB", "Datenschutz"]) expect(screen.getByRole("link", { name }).getAttribute("target")).toBe("_blank");
    fireEvent.change(screen.getByLabelText("E-Mail"), { target: { value: "a@b.ch" } });
    fireEvent.change(screen.getByLabelText("Passwort"), { target: { value: "geheim123" } });
    click("Weiter");

    fireEvent.change(await screen.findByLabelText("Wie heisst deine Bar?"), { target: { value: "Müllers Bar" } });
    expect(mocks.authenticate).toHaveBeenCalledWith("signup", "a@b.ch", "geheim123");
    expect(screen.getByText("Deine Karte wird gelesen")).toBeTruthy();
    click("Weiter");
    await screen.findByRole("heading", { name: "Deine Karte wird gelesen" });
    expect(mocks.name).toHaveBeenCalledWith("bar-1", "Müllers Bar", "mullers-bar");

    await act(async () => finishReading({ ok: true, proposal }));
    await screen.findByRole("heading", { name: "Welcher Preis?" });
    fireEvent.change(screen.getByLabelText("Preis in Franken"), { target: { value: "8.50" } });
    click("8.50 speichern");
    await screen.findByRole("heading", { name: "2 Getränke bereit" });
    click("Alles übernehmen");

    await screen.findByRole("heading", { name: "Welche Farben passen?" });
    expect(JSON.parse(mocks.save.mock.calls[0][1])).toMatchObject({ displayName: "Müllers Bar", categories: [{ drinks: [{ name: "Lager" }, { name: "IPA", variants: [{ price: 850 }] }] }] });
    click("Koralle auf Petrol");
    click("Bar veröffentlichen");
    await waitFor(() => expect(mocks.router.replace).toHaveBeenCalledWith("/dashboard/bars/bar-1/teilen"));
    expect(JSON.parse(mocks.save.mock.calls[1][1]).theme).toEqual({ background: "#0f3d3e", accent: "#ff9f7a" });
  });

  it("offers another try and typing by hand when reading fails", async () => {
    mocks.fetch.mockImplementation((url: string) => Promise.resolve(url.startsWith("/api/slug") ? Response.json({ available: true }) : new Response(null, { status: 400 })));
    const { container } = render(<SetupFlow signedIn />);
    pick(container, photo);
    click("Weiter");
    fireEvent.change(await screen.findByLabelText("Wie heisst deine Bar?"), { target: { value: "Fest" } });
    await waitFor(() => expect(mocks.cancel).toHaveBeenCalledWith("bar-1", ["import-1"]));
    click("Weiter");
    expect((await screen.findByRole("alert")).textContent).toContain("nicht hochgeladen");
    expect(screen.getByRole("link", { name: "Von Hand eintragen" }).getAttribute("href")).toBe("/dashboard/bars/bar-1");
    click("Nochmals versuchen");
    await waitFor(() => expect(mocks.prepare).toHaveBeenCalledTimes(2));
  });

  it("reads all pages of a menu in one import", async () => {
    const { container } = render(<SetupFlow signedIn />);
    const page = (name: string) => new File([name], name, { type: "image/jpeg" });
    const [first, blurry, second, third] = ["1.jpg", "unscharf.jpg", "2.jpg", "3.jpg"].map(page);
    pick(container, first, blurry);
    await screen.findByRole("heading", { name: "Ist das die ganze Karte?" });
    click("Foto 2 entfernen");
    pick(container, second, third);
    expect(screen.getAllByRole("listitem").map((row) => row.querySelector(".truncate")?.textContent)).toEqual(["1.jpg", "2.jpg", "3.jpg"]);
    pick(container, ...Array.from({ length: 8 }, (_, index) => page(`${index}.jpg`)));
    expect(screen.getByRole("alert").textContent).toContain("Höchstens 10");
    expect(mocks.prepare).not.toHaveBeenCalled();
    click("Weiter");

    await screen.findByLabelText("Wie heisst deine Bar?");
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalledWith("/api/menu-import", expect.anything()));
    const calls = mocks.fetch.mock.calls.filter(([url]) => !url.startsWith("/api/slug"));
    expect(calls.slice(0, 3).map(([url, init]) => [url, init.body])).toEqual([["https://storage.test/1", first], ["https://storage.test/2", second], ["https://storage.test/3", third]]);
    expect(JSON.parse(calls[3][1].body)).toEqual({ barId: "bar-1", importIds: ["import-1", "import-2", "import-3"] });

    // Going back and on again does not read the same pages twice.
    await act(async () => finishReading({ ok: true, proposal }));
    act(() => history.back());
    await screen.findByRole("heading", { name: "Ist das die ganze Karte?" });
    click("Weiter");
    await screen.findByText("2 Getränke gefunden");
    expect(mocks.prepare).toHaveBeenCalledTimes(1);
  });

  it("skips the check of the pages for a single PDF", async () => {
    const { container } = render(<SetupFlow signedIn />);
    pick(container, new File(["x"], "karte.pdf", { type: "application/pdf" }));
    await screen.findByLabelText("Wie heisst deine Bar?");
    await waitFor(() => expect(mocks.prepare).toHaveBeenCalledWith("bar-1", [{ size: 1, type: "application/pdf" }]));
  });

  it("starts without a menu and opens the editor", async () => {
    render(<SetupFlow signedIn />);
    click("Ohne Karte starten");
    fireEvent.change(await screen.findByLabelText("Wie heisst deine Bar?"), { target: { value: "Fest" } });
    click("Weiter");
    await waitFor(() => expect(mocks.router.push).toHaveBeenCalledWith("/dashboard/bars/bar-1"));
    expect(mocks.prepare).not.toHaveBeenCalled();
  });

  it("refuses unsupported files and shows sign-in errors in place", async () => {
    const { container } = render(<SetupFlow signedIn={false} landing />);
    pick(container, new File(["x"], "karte.txt", { type: "text/plain" }));
    expect(screen.getByRole("alert").textContent).toContain("Erlaubt sind");
    mocks.authenticate.mockResolvedValue({ ok: false, error: "E-Mail-Adresse oder Passwort ist falsch." });
    pick(container, photo);
    await screen.findByRole("heading", { name: "Ist das die ganze Karte?" });
    click("Weiter");
    await screen.findByRole("heading", { name: "Konto erstellen" });
    click("Ich habe schon ein Konto");
    fireEvent.change(screen.getByLabelText("E-Mail"), { target: { value: "a@b.ch" } });
    fireEvent.change(screen.getByLabelText("Passwort"), { target: { value: "falsch" } });
    click("Anmelden");
    expect((await screen.findByRole("alert")).textContent).toContain("falsch");
    expect(mocks.startBar).not.toHaveBeenCalled();
  });
});
