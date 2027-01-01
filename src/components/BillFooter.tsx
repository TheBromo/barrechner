"use client";

import { useState } from "react";
import { visibleBillOptions } from "@/lib/bill";
import { formatPrice, parsePrice } from "@/lib/format";
import type { Payment } from "@/lib/sales-outbox";
import type { Menu } from "@/lib/types";
import { calculatorTexts } from "@/lib/wording";
import { Icon } from "./ui";

/** Values of the note and coin buttons in the bill, in Rappen. */
const CASH_VALUES = [10_000, 5_000, 2_000, 1_000, 500, 200, 100, 50];

type BillFooterProps = {
  /** Decides what the bill offers and how it is worded. */
  menu: Pick<Menu, "hiddenInBill" | "twintCode" | "wording">;
  /** Total in Rappen. */
  total: number;
  /** Called when the guest has paid. */
  onDone: (payment: Payment) => void;
  onShowTwint: () => void;
};

/**
 * The part of the bill with the change and the ways to pay. The editor also shows it as a preview.
 *
 * Tap the notes and coins the guest hands over, or type the amount. The bill then shows how much is
 * missing or how much change to give back. The owner can hide this and each way to pay.
 */
export default function BillFooter({ menu, total, onDone, onShowTwint }: BillFooterProps) {
  const [given, setGiven] = useState("");
  const texts = calculatorTexts(menu.wording);
  const shows = visibleBillOptions(menu);
  const amount = parsePrice(given);
  const changeDue = Number.isNaN(amount) ? null : amount - total;
  const [status, message] = changeDue === null ? ["", texts.guestGives]
    : changeDue < 0 ? ["missing", texts.missing]
      : changeDue === 0 ? ["exact", texts.exact] : ["return", texts.giveBack];
  return (
    <div className="bill-footer">
      {shows.change && <>
        <p role="status" className={`bill-message ${status}`}><span>{message}</span>{changeDue ? <strong>{formatPrice(Math.abs(changeDue))}</strong> : changeDue === 0 && <Icon name="check" size={28} />}</p>
        <div className="money-grid">
          {CASH_VALUES.map((value) => <button key={value} type="button" aria-label={texts.addCash(formatPrice(value))} onClick={() => setGiven(formatPrice((Number.isNaN(amount) ? 0 : amount) + value))} className="note-button">{value < 100 ? formatPrice(value) : value / 100}</button>)}
        </div>
        <div className="flex gap-2">
          <input inputMode="decimal" autoComplete="off" aria-label={texts.received} placeholder={texts.otherAmount} value={given} onChange={(event) => setGiven(event.target.value)} className="field-input note-input" />
          {given && <button type="button" onClick={() => setGiven("")} aria-label={texts.clearAmount} className="step-button h-auto"><Icon name="close" /></button>}
        </div>
      </>}
      {shows.twint && <button type="button" className={`accent-button ${shows.cash || shows.card ? "outlined" : ""}`} onClick={onShowTwint}><Icon name="qr" />{texts.showTwint}</button>}
      {(shows.card || shows.cash) && (
        <div className="flex gap-2 *:flex-1">
          {shows.card && <button type="button" className={`accent-button ${shows.cash ? "outlined" : ""}`} onClick={() => onDone("card")}><Icon name="card" />{texts.paid.card}</button>}
          {shows.cash && <button type="button" className="accent-button" onClick={() => onDone("cash")}><Icon name="check" />{texts.paid.cash}</button>}
        </div>
      )}
    </div>
  );
}
