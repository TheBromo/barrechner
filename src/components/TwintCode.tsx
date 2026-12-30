"use client";

import { useMemo } from "react";
import { renderSVG } from "uqr";
import { formatPrice } from "@/lib/format";
import { paymentLinkWithAmount } from "@/lib/twint";
import type { BarConfig } from "@/lib/types";
import { BottomEdge } from "./PageColor";
import { Icon, Sheet } from "./ui";
import { useWakeLock } from "./useWakeLock";

/** Draws a QR code for payments with TWINT. It is always black on white, so that every phone can scan it. */
export function TwintQr({ code }: { code: string }) {
  const svg = useMemo(() => renderSVG(code, { border: 2, ecc: "M" }), [code]);
  return <div role="img" aria-label="TWINT-Code" className="twint-qr" dangerouslySetInnerHTML={{ __html: svg }} />;
}

type TwintPaymentProps = {
  /** Where the guest pays: a code without an amount, or a link that gets the total. */
  twint: Pick<BarConfig, "twintCode" | "twintLink">;
  /** Total in Rappen. */
  total: number;
  onPaid: () => void;
  onClose: () => void;
};

/** Shows a QR code to the guest. Without a payment link, the guest types the amount. The team then confirms the payment. */
export function TwintPayment({ twint: { twintCode, twintLink }, total, onPaid, onClose }: TwintPaymentProps) {
  useWakeLock();
  return (
    <Sheet label="Mit TWINT bezahlen" onClose={onClose} variant="twint">
      <BottomEdge color="#ffffff" />
      <button type="button" className="bill-back" onClick={onClose}><Icon name="back" />Zurück</button>
      <div className="twint-guest">
        <p className="twint-total">CHF {formatPrice(total)}</p>
        <p>{twintLink ? "Mit der Handykamera scannen" : "Code scannen und Betrag eingeben"}</p>
        <TwintQr code={twintLink ? paymentLinkWithAmount(twintLink, total) : twintCode ?? ""} />
      </div>
      <div className="twint-actions">
        <p>Zeigt das Handy des Gasts die Zahlung und den richtigen Betrag?</p>
        <button type="button" className="primary-button" onClick={onPaid}><Icon name="check" />Mit TWINT bezahlt</button>
      </div>
    </Sheet>
  );
}
