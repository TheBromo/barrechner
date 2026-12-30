import { expect, it } from "vitest";
import { parsePaymentLink, paymentLinkWithAmount } from "./twint";

it("accepts links of providers that take an amount, and nothing else", () => {
  expect(parsePaymentLink(" pay.raisenow.io/pprjw ")).toBe("https://pay.raisenow.io/pprjw");
  expect(parsePaymentLink("https://festbar.payrexx.com/de-CH/vpos")).toBe("https://festbar.payrexx.com/de-CH/vpos");
  for (const link of [
    "", "Bier", "javascript:alert(1)", "http://pay.raisenow.io/pprjw", "https://pay.raisenow.io/", "https://pay.raisenow.io.example.com/pprjw",
    "https://pay.raisenow.io@example.com/pprjw", "https://festbar.payrexx.com/de-CH/", "https://example.com/vpos", "https://go.twint.ch/1/e/tw?tw=acq.abc",
  ]) expect(parsePaymentLink(link), link).toBeNull();
});

it("adds the amount in francs and replaces an amount that is already there", () => {
  expect(paymentLinkWithAmount("https://pay.raisenow.io/pprjw", 2450)).toBe("https://pay.raisenow.io/pprjw?amount.values=24.50&amount.custom=false");
  expect(paymentLinkWithAmount("https://pay.raisenow.io/pprjw?amount.values=50,100&amount.default=50&reference.campaign_id=Fest", 1805))
    .toBe("https://pay.raisenow.io/pprjw?amount.values=18.05&reference.campaign_id=Fest&amount.custom=false");
  expect(paymentLinkWithAmount("https://festbar.payrexx.com/de-CH/vpos?amount=1", 500)).toBe("https://festbar.payrexx.com/de-CH/vpos?amount=5.00&currency=CHF");
});
