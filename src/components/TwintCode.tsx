"use client";

import { useMemo } from "react";
import { renderSVG } from "uqr";
import { formatPrice } from "@/lib/format";
import type { CalculatorTexts } from "@/lib/wording";
import { BottomEdge } from "./PageColor";
import { Icon, Sheet } from "./ui";
import { useWakeLock } from "./useWakeLock";

/** Draws a QR code with the text of the bar's own TWINT code. It is always black on white, so that every phone can scan it. */
export function TwintQr({ code }: { code: string }) {
  const svg = useMemo(() => renderSVG(code, { border: 2, ecc: "M" }), [code]);
  return <div role="img" aria-label="TWINT-Code" className="twint-qr" dangerouslySetInnerHTML={{ __html: svg }} />;
}

type TwintPaymentProps = {
  code: string;
  /** Total in Rappen. */
  total: number;
  texts: CalculatorTexts;
  onPaid: () => void;
  onClose: () => void;
};

/** Shows the TWINT code to the guest, who scans it and types the amount. The team then confirms the payment. */
export function TwintPayment({ code, total, texts, onPaid, onClose }: TwintPaymentProps) {
  useWakeLock();
  return (
    <Sheet label={texts.payWithTwint} onClose={onClose} variant="twint">
      <BottomEdge color="#ffffff" />
      <button type="button" className="bill-back" onClick={onClose}><Icon name="back" />{texts.back}</button>
      <div className="twint-guest">
        <p className="twint-total">CHF {formatPrice(total)}</p>
        <p>{texts.twintInstruction}</p>
        <TwintQr code={code} />
      </div>
      <div className="twint-actions">
        <p>{texts.twintQuestion}</p>
        <button type="button" className="primary-button" onClick={onPaid}><Icon name="check" />{texts.paid.twint}</button>
      </div>
    </Sheet>
  );
}
