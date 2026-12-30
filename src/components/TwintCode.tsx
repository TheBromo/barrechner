"use client";

import { useMemo } from "react";
import { renderSVG } from "uqr";
import { formatPrice } from "@/lib/format";
import { codeWithAmount, linkProvider } from "@/lib/twint";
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
  code: string;
  /** Puts the total into the code, so that the guest does not have to type it. */
  withAmount: boolean;
  /** Total in Rappen. */
  total: number;
  onPaid: () => void;
  onClose: () => void;
};

/** Shows a QR code to the guest. If the code has no amount, the guest types it. The team then confirms the payment. */
export function TwintPayment({ code, withAmount, total, onPaid, onClose }: TwintPaymentProps) {
  useWakeLock();
  return (
    <Sheet label="Mit TWINT bezahlen" onClose={onClose} variant="twint">
      <BottomEdge color="#ffffff" />
      <button type="button" className="bill-back" onClick={onClose}><Icon name="back" />Zurück</button>
      <div className="twint-guest">
        <p className="twint-total">CHF {formatPrice(total)}</p>
        <p>{`Mit der ${scannerFor(code)} scannen${withAmount ? "" : " und Betrag eingeben"}`}</p>
        <TwintQr code={withAmount ? codeWithAmount(code, total) : code} />
      </div>
      <div className="twint-actions">
        <p>Zeigt das Handy des Gasts die Zahlung und den richtigen Betrag?</p>
        <button type="button" className="primary-button" onClick={onPaid}><Icon name="check" />Mit TWINT bezahlt</button>
      </div>
    </Sheet>
  );
}
