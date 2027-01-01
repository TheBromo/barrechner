// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ prepare: vi.fn(), push: vi.fn() }));
vi.mock("@/app/dashboard/actions", () => ({ prepareBarImportAction: mocks.prepare, cancelBarImportAction: vi.fn(), saveDraftAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));

import { emptyConfig } from "@/lib/seed";
import MenuReimport from "./MenuReimport";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("reads two photos as one menu and shows both next to an uncertain price", async () => {
  // jsdom has no object URLs.
  URL.createObjectURL = (file) => `blob:${(file as File).name}`;
  URL.revokeObjectURL = () => {};
  mocks.prepare.mockResolvedValue({ ok: true, uploads: [1, 2].map((id) => ({ importId: `import-${id}`, uploadUrl: `https://storage.test/${id}` })) });
  const proposal = { categories: [{ id: "c", name: "Bier", emoji: "🍺", items: [{ id: "d", name: "Lager", note: "", variants: [{ id: "v", label: "Standard", price: null }] }] }], warnings: [] };
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ok: true, proposal })));
  const { container } = render(<MenuReimport barId="bar-1" config={emptyConfig("Fest")} />);
  const pick = (name: string) => fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [new File(["x"], name, { type: "image/jpeg" })] } });

  pick("vorne.jpg");
  pick("hinten.jpg");
  expect(mocks.prepare).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Weiter" }));
  await screen.findByRole("heading", { name: "Welcher Preis?" });
  fireEvent.click(screen.getByRole("button", { name: "Karte ansehen" }));
  await waitFor(() => expect([...container.querySelectorAll(".menu-photo img")].map((image) => image.getAttribute("src"))).toEqual(["blob:vorne.jpg", "blob:hinten.jpg"]));
});
