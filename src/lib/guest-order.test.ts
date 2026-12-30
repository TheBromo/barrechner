import { expect, it } from "vitest";
import { guestOrderPath, readGuestOrder } from "./guest-order";
import { starterConfig } from "./seed";

const menu = { ...starterConfig(), revision: 7 };

it("passes an order to the guest's page through its address", () => {
  const path = guestOrderPath(menu, [{ key: "lager:3dl", qty: 2 }, { key: "weisswein:75cl", qty: 1 }]);
  expect(path).toBe("/bestellung?v=7&o=0x2-3x1");
  expect(readGuestOrder(menu, "0x2-3x1")).toEqual([{ name: "Lager", size: "3 dl", price: 500, qty: 2 }, { name: "Weisswein", size: "75 cl", price: 3600, qty: 1 }]);
});

it("rejects orders that do not fit the menu", () => {
  expect(guestOrderPath(menu, [{ key: "gin:4cl", qty: 1 }])).toBeNull();
  expect(guestOrderPath(menu, [])).toBeNull();
  for (const text of ["", "99x1", "0x0", "0x1001", "0x-1", "0x1-", "0x1.5", "<b>", Array(201).fill("0x1").join("-")]) expect(readGuestOrder(menu, text), text).toBeNull();
});
