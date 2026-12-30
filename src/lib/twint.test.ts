import { expect, it } from "vitest";
import { codeWithAmount, takesAmount } from "./twint";

const LINK = "https://go.twint.ch/1/e/tw?tw=acq.abc_DE-1.";

it("adds amounts only to TWINT's own payment links", () => {
  for (const code of [LINK, `${LINK}&trxInfo=Bar`]) expect(takesAmount(code), code).toBe(true);
  for (const code of ["", "02:abc#def", "https://example.com/?tw=acq.abc", "https://go.twint.ch.example.com/1/e/tw?tw=acq.abc", "https://go.twint.ch/1/e/tw", `${LINK}#x`]) {
    expect(takesAmount(code), code).toBe(false);
  }
});

it("writes the amount in francs and changes nothing else", () => {
  expect(codeWithAmount(LINK, 2450)).toBe(`${LINK}&amount=24.50`);
  expect(codeWithAmount(`${LINK}&amount=1&trxInfo=A%2FB`, 1805)).toBe(`${LINK}&trxInfo=A%2FB&amount=18.05`);
});
