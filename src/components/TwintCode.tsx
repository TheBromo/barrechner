"use client";

import { useMemo } from "react";
import { renderSVG } from "uqr";
import { formatPrice } from "@/lib/format";
import { codeWithAmount, linkProvider } from "@/lib/twint";
import type { BarConfig } from "@/lib/types";
import { BottomEdge } from "./PageColor";
import { Icon, Sheet } from "./ui";
import { useWakeLock } from "./useWakeLock";

/** Draws a QR code for payments with TWINT. It is always black on white, so that every phone can scan it. */
export function TwintQr({ code }: { code: string }) {
  const svg = useMemo(() => renderSVG(code, { border: 2, ecc: "M" }), [code]);
  return <div role="img" aria-label="TWINT-Code" className="twint-qr" dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** What the guest scans the code with. The links of other providers open a website, which then opens the TWINT app. */
export const scannerFor = (code: string) => (["raisenow", "payrexx"].includes(linkProvider(code) ?? "") ? "Handykamera" : "TWINT-App");

type TwintPaymentProps = {
  twint: Pick<BarConfig, "twintCode" | "twintMode">;
  /** Address of the page with the order, for the mode `order`. `null` while the owner tries out a draft. */
  orderUrl: string | null;
  /** Total in Rappen. */
  total: number;
  /** Opens the page with the order for the owner, because guests cannot open the one of a draft. */
  onShowOrder: () => void;
  onPaid: () => void;
  onClose: () => void;
};

/** Shows the guest how to pay, in the way that the owner chose. The team then confirms the payment. */
export function TwintPayment({ twint: { twintCode = "", twintMode }, orderUrl, total, onShowOrder, onPaid, onClose }: TwintPaymentProps) {
  useWakeLock();
  const code = twintMode === "order" ? orderUrl : twintMode === "amount" ? codeWithAmount(twintCode, total) : twintCode;
  const instruction = twintMode === "order" ? "Mit der Handykamera scannen"
    : `Mit der ${scannerFor(twintCode)} scannen${twintMode === "amount" ? "" : " und Betrag eingeben"}`;
  return (
    <Sheet label="Mit TWINT bezahlen" onClose={onClose} variant="twint">
      <BottomEdge color="#ffffff" />
      <button type="button" className="bill-back" onClick={onClose}><Icon name="back" />Zurück</button>
      <div className="twint-guest">
        <p className="twint-total">CHF {formatPrice(total)}</p>
        {code ? <><p>{instruction}</p><TwintQr code={code} /></> : (
          <div className="my-auto grid gap-4">
            <p>Sobald die Bar veröffentlicht ist, erscheint hier der Code zur Bestellung.</p>
            <button type="button" className="secondary-button" onClick={onShowOrder}>So sieht es der Gast</button>
          </div>
        )}
      </div>
      <div className="twint-actions">
        <p>{twintMode === "order" ? `Zeigt das Handy des Gasts eine Zahlung von mindestens CHF ${formatPrice(total)}?` : "Zeigt das Handy des Gasts die Zahlung und den richtigen Betrag?"}</p>
        <button type="button" className="primary-button" onClick={onPaid}><Icon name="check" />Mit TWINT bezahlt</button>
      </div>
    </Sheet>
  );
}
