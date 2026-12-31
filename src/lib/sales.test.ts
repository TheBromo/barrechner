import { randomUUID } from "node:crypto";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", async (original) => {
  const { DatabaseError } = await original<typeof import("./db")>();
  const { testDatabase } = await import("../../test/database");
  return { ...await testDatabase(), DatabaseError };
});

import { query } from "./db";
import { nameBar, publishBar, renameBar, saveDraft, startBar } from "./bars";
import { salesReport, storeSales } from "./sales";
import type { OutgoingSale } from "./sales-outbox";
import { starterConfig } from "./seed";

let owner = "";
let barId = "";
const NOW = Date.parse("2026-07-05T00:30:00Z"); // 02:30 in the night to Sunday
const HOUR = 60 * 60 * 1000;
const sale = (change: Partial<OutgoingSale> = {}): OutgoingSale =>
  ({ id: randomUUID(), revision: 1, byCard: false, soldAt: NOW, voided: false, lines: [{ key: "lager:3dl", qty: 2 }], ...change });
const send = (sales: unknown[], sentAt = NOW, slug = "festbar") => storeSales(slug, { sentAt, sales });

beforeAll(async () => {
  [{ id: owner }] = await query<{ id: string }>("insert into users(email, password_hash) values('owner@example.ch', 'x') returning id");
  barId = await startBar(owner);
  await nameBar(owner, barId, "Festbar", "festbar");
  await saveDraft(owner, barId, starterConfig("Festbar"), []);
  await publishBar(owner, barId);
});
beforeEach(async () => {
  vi.spyOn(Date, "now").mockReturnValue(NOW);
  await query("delete from sales");
});

it("sums up drinks, payments and hours, and counts the night to the day before", async () => {
  await send([
    sale({ soldAt: NOW - 4 * HOUR }),
    sale({ byCard: true, lines: [{ key: "lager:3dl", qty: 1 }, { key: "weisswein:75cl", qty: 1 }] }),
  ]);
  expect(await salesReport(barId)).toEqual({
    days: ["2026-07-04"], day: "2026-07-04", orders: 2, quantity: 4, cash: 1000, card: 4100, twint: 0,
    drinks: [
      { drink: "Lager", size: "3 dl", quantity: 3, cardQuantity: 1, twintQuantity: 0, amount: 1500 },
      { drink: "Weisswein", size: "75 cl", quantity: 1, cardQuantity: 1, twintQuantity: 0, amount: 3600 },
    ],
    hours: [
      { hour: 22, orders: 1, amount: 1000 }, { hour: 23, orders: 0, amount: 0 }, { hour: 0, orders: 0, amount: 0 },
      { hour: 1, orders: 0, amount: 0 }, { hour: 2, orders: 1, amount: 4100 },
    ],
  });
});

it("counts TWINT separately from cash and card", async () => {
  await send([sale({ byTwint: true }), sale({ byTwint: false }), sale({ byCard: true, byTwint: true })]);
  expect(await salesReport(barId)).toMatchObject({ orders: 2, cash: 1000, card: 0, twint: 1000, drinks: [{ quantity: 4, cardQuantity: 0, twintQuantity: 2 }] });
});

it("filters by day and shows the latest day by default", async () => {
  await send([sale({ soldAt: NOW - 24 * HOUR, lines: [{ key: "wasser:3dl", qty: 1 }] }), sale()]);
  expect(await salesReport(barId, "unsinn")).toMatchObject({ days: ["2026-07-04", "2026-07-03"], day: "2026-07-04", cash: 1000 });
  expect(await salesReport(barId, "2026-07-03")).toMatchObject({ day: "2026-07-03", cash: 300 });
  expect(await salesReport(barId, "alle")).toMatchObject({ day: null, orders: 2, cash: 1300, hours: [] });
});

it("counts an order once and never after it was brought back, in whatever order the messages arrive", async () => {
  const twice = sale();
  await send([twice]);
  await send([twice]);
  const undone = sale();
  await send([{ ...undone, voided: true }]);
  await send([undone]);
  expect(await salesReport(barId)).toMatchObject({ orders: 1, cash: 1000 });
  await send([{ ...twice, voided: true }]);
  expect(await salesReport(barId)).toMatchObject({ days: [], day: null, orders: 0, cash: 0, drinks: [] });
});

it("corrects the clock of the device", async () => {
  const wrong = NOW - 400 * 24 * HOUR;
  await send([sale({ soldAt: wrong - HOUR })], wrong);
  expect((await salesReport(barId)).hours).toEqual([{ hour: 1, orders: 1, amount: 1000 }]);
});

it("takes prices from the menu that was sold and leaves out what does not fit it", async () => {
  const dearer = starterConfig("Festbar");
  dearer.categories[0].drinks[0].variants[0].price = 700;
  await saveDraft(owner, barId, dearer, []);
  await publishBar(owner, barId);
  await send([
    sale(), sale({ revision: 2 }), sale({ revision: 99 }), sale({ lines: [{ key: "gin:4cl", qty: 1 }] }),
    sale({ lines: [{ key: "lager:3dl", qty: -5 }] }), sale({ id: "x" }), null, { ...sale(), lines: [null] },
  ]);
  await storeSales("festbar", null);
  await send([sale()], NOW, "unbekannt");
  expect(await salesReport(barId)).toMatchObject({ orders: 2, cash: 2400 });
});

it("accepts sales from the old address of a renamed bar, and deletes them with the bar", async () => {
  await renameBar(owner, barId, "neue-festbar");
  await send([sale()]);
  expect(await salesReport(barId)).toMatchObject({ orders: 1 });
  await query("delete from bars where id = $1", [barId]);
  expect(await query("select 1 from sales")).toEqual([]);
});
