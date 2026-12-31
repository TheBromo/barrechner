import { expect, it } from "vitest";
import { visibleBillOptions } from "./bill";

it("shows everything the owner did not hide, and TWINT only with a code", () => {
  expect(visibleBillOptions({})).toEqual({ cash: true, change: true, card: true, twint: false });
  expect(visibleBillOptions({ twintCode: "x", hiddenInBill: ["change"] })).toEqual({ cash: true, change: false, card: true, twint: true });
  expect(visibleBillOptions({ twintCode: "x", hiddenInBill: ["cash", "card"] })).toEqual({ cash: false, change: false, card: false, twint: true });
});

it("always leaves a way to complete the order", () => {
  expect(visibleBillOptions({ hiddenInBill: ["cash", "card"] })).toMatchObject({ cash: true, card: true });
  expect(visibleBillOptions({ twintCode: "x", hiddenInBill: ["cash", "card", "twint"] })).toMatchObject({ cash: true, card: true, twint: false });
});
