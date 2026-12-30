// @vitest-environment jsdom

import { beforeEach, expect, it, vi } from "vitest";
import { recordSale, sendSales, voidSale, type SalesRequest } from "./sales-outbox";

const line = { key: "lager:3dl", drinkName: "Lager", variantLabel: "3 dl", price: 500, qty: 2 };
const request = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const bodies = () => request.mock.calls.map(([, init]) => JSON.parse(String(init.body)) as SalesRequest);
const waiting = () => JSON.parse(localStorage.getItem("barrechner-sales:bar") ?? "[]") as unknown[];
const done = () => Promise.resolve(new Response(null, { status: 204 }));

beforeEach(() => {
  localStorage.clear();
  request.mockReset().mockImplementation(done);
  vi.stubGlobal("fetch", request);
});

it("sends a sale without its price and then forgets it", async () => {
  const sale = recordSale("bar", 3, [line], "card");
  await vi.waitFor(() => expect(waiting()).toEqual([]));
  expect(bodies()).toEqual([{ sentAt: expect.any(Number), sales: [{ ...sale, revision: 3, byCard: true, byTwint: false, voided: false, lines: [{ key: "lager:3dl", qty: 2 }] }] }]);
});

it("keeps sales while there is no connection or the server fails, and sends them all later", async () => {
  request.mockRejectedValue(new TypeError("offline"));
  for (let index = 0; index < 25; index += 1) recordSale("bar", 1, [line], "cash");
  await sendSales("bar");
  request.mockResolvedValue(new Response(null, { status: 503 }));
  await vi.waitFor(async () => { await sendSales("bar"); expect(request.mock.results.length).toBeGreaterThan(1); });
  expect(waiting()).toHaveLength(25);
  request.mockReset().mockImplementation(done);
  await vi.waitFor(async () => { await sendSales("bar"); expect(waiting()).toEqual([]); });
  expect(bodies().map((body) => body.sales.length)).toEqual([20, 5]);
});

it("sends a sale again if it was brought back while it was being sent", async () => {
  let answer = (response: Response) => { void response; };
  request.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
  const sale = recordSale("bar", 1, [line], "cash");
  voidSale("bar", sale);
  answer(new Response(null, { status: 204 }));
  await vi.waitFor(() => expect(waiting()).toEqual([]));
  expect(bodies().map((body) => body.sales.map((item) => item.voided))).toEqual([[false], [true]]);
});
