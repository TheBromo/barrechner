// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { starterConfig } from "@/lib/seed";
import GuestOrder from "./GuestOrder";

vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
afterEach(cleanup);

it("adds the tip to the payment, and stops at an amount that looks like a typo", () => {
  render(<GuestOrder bar={starterConfig("Bar")} link="https://pay.raisenow.io/abcde" lines={[{ name: "Lager", size: "3 dl", price: 500, qty: 2 }, { name: "Wasser", size: "Standard", price: 300, qty: 1 }]} />);
  const amount = () => new URL(screen.getByRole<HTMLAnchorElement>("link", { name: "Mit TWINT bezahlen" }).href).searchParams.get("amount.values");
  const type = (value: string) => fireEvent.change(screen.getByLabelText("Anderes Trinkgeld in Franken"), { target: { value } });
  expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["2 ×Lager 3 dl10.00", "1 ×Wasser3.00"]);
  expect(amount()).toBe("13.00");
  fireEvent.click(screen.getByRole("button", { name: "2.00 Franken Trinkgeld" }));
  expect(amount()).toBe("15.00");
  type("1,50");
  expect(amount()).toBe("14.50");
  for (const value of ["-5", "abc", "500"]) {
    type(value);
    expect(screen.queryByRole("link", { name: "Mit TWINT bezahlen" }), value).toBeNull();
  }
  fireEvent.click(screen.getByRole("button", { name: "Kein Trinkgeld" }));
  expect(amount()).toBe("13.00");
});
