import { expect, it } from "vitest";
import { codeType, codeWithAmount, linkProvider, parsePaymentLink } from "./twint";

const TWINT = "https://go.twint.ch/1/e/tw?tw=acq.abc_DE-1.";
const RAISENOW = "https://pay.raisenow.io/pprjw";
const PAYREXX = "https://festbar.payrexx.com/de-CH/vpos";

it("recognises the payment links of three providers", () => {
  expect([TWINT, `${TWINT}&trxInfo=Bar`, RAISENOW, PAYREXX].map(linkProvider)).toEqual(["twint", "twint", "raisenow", "payrexx"]);
  for (const code of [
    "", "02:abc#def", "https://example.com/?tw=acq.abc", "https://go.twint.ch.example.com/1/e/tw?tw=acq.abc", "https://go.twint.ch/1/e/tw", `${TWINT}#x`,
    "http://pay.raisenow.io/pprjw", "https://pay.raisenow.io/", "https://pay.raisenow.io@example.com/pprjw", "https://festbar.payrexx.com/de-CH/", "https://example.com/vpos",
  ]) expect(linkProvider(code), code).toBeNull();
});

it("tells the code of a TWINT sticker from payment links and other codes", () => {
  const plain = `02:${"0a".repeat(16)}#${"1f".repeat(20)}#`;
  expect([plain, RAISENOW, "02:abc#def", "https://example.com"].map(codeType)).toEqual(["sticker", "raisenow", "other", "other"]);
});

it("completes a typed link and rejects others", () => {
  expect(parsePaymentLink(" pay.raisenow.io/pprjw ")).toBe(RAISENOW);
  expect(parsePaymentLink(TWINT)).toBe(TWINT);
  for (const link of ["", "Bier", "javascript:alert(1)", `${RAISENOW}?${"x".repeat(1000)}`]) expect(parsePaymentLink(link), link).toBeNull();
});

it("writes the amount the way each provider expects it and changes nothing else", () => {
  expect(codeWithAmount(TWINT, 2450)).toBe(`${TWINT}&amount=24.50`);
  expect(codeWithAmount(`${TWINT}&amount=1&trxInfo=A%2FB`, 1805)).toBe(`${TWINT}&trxInfo=A%2FB&amount=18.05`);
  expect(codeWithAmount(RAISENOW, 500)).toBe(`${RAISENOW}?amount.values=5.00&amount.custom=false`);
  expect(codeWithAmount(`${RAISENOW}?amount.values=50,100&amount.default=50&reference.campaign_id=Fest`, 500)).toBe(`${RAISENOW}?reference.campaign_id=Fest&amount.values=5.00&amount.custom=false`);
  expect(codeWithAmount(`${PAYREXX}?amount=1`, 500)).toBe(`${PAYREXX}?amount=5.00&currency=CHF`);
  expect(codeWithAmount("02:abc#def", 500)).toBe("02:abc#def");
});
