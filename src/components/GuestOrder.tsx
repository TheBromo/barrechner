"use client";

import { useState, type CSSProperties } from "react";
import { track } from "@/lib/analytics";
import { formatPrice, parsePrice } from "@/lib/format";
import type { GuestOrderLine } from "@/lib/guest-order";
import { DEFAULT_SIZE } from "@/lib/menu";
import { themeVariables } from "@/lib/theme";
import { codeWithAmount } from "@/lib/twint";
import type { BarConfig } from "@/lib/types";
import { BarLogo } from "./MenuBoard";
import { Icon } from "./ui";

/** Tips that the guest can choose with one tap, in Rappen. */
const TIPS = [0, 100, 200, 500];
/** Protects against a typo such as 500 instead of 5.00. */
const MAX_TIP = 20_000;

type Props = {
  bar: Pick<BarConfig, "displayName" | "logoUrl" | "logoEmoji" | "theme">;
  lines: GuestOrderLine[];
  /** Payment link of the bar, without an amount. */
  link: string;
  /** Tries out a draft, so nothing is measured. */
  preview?: boolean;
};

/** Shows guests what they ordered, lets them add a tip and leads to the payment. */
export default function GuestOrder({ bar, lines, link, preview = false }: Props) {
  const [chosenTip, setChosenTip] = useState(0);
  const [typedTip, setTypedTip] = useState("");
  const typed = parsePrice(typedTip);
  const invalid = typedTip.trim() !== "" && !(typed <= MAX_TIP);
  const tip = typedTip.trim() === "" ? chosenTip : invalid ? 0 : typed;
  const subtotal = lines.reduce((sum, line) => sum + line.price * line.qty, 0);
  const total = subtotal + tip;
  return (
    <div className="calculator-theme guest-order" style={themeVariables(bar.theme.background, bar.theme.accent) as CSSProperties}>
      <header className="calculator-header"><BarLogo config={bar} /><p className="min-w-0 truncate text-xl font-black">{bar.displayName}</p></header>
      <main className="guest-order-body">
        <h1 className="text-2xl font-black">Deine Bestellung</h1>
        <ul className="guest-order-lines">
          {lines.map((line, index) => (
            <li key={index}>
              <strong className="w-10">{line.qty} ×</strong>
              <span className="min-w-0 flex-1 break-words">{line.name}{line.size !== DEFAULT_SIZE && <span className="theme-muted"> {line.size}</span>}</span>
              <strong>{formatPrice(line.price * line.qty)}</strong>
            </li>
          ))}
        </ul>
        <section className="grid gap-2" aria-labelledby="tip-title">
          <h2 id="tip-title" className="text-lg font-bold">Trinkgeld</h2>
          <div className="money-grid">
            {TIPS.map((value) => <button key={value} type="button" className="note-button" aria-pressed={!typedTip.trim() && chosenTip === value} aria-label={value ? `${formatPrice(value)} Franken Trinkgeld` : "Kein Trinkgeld"} onClick={() => { setChosenTip(value); setTypedTip(""); }}>{value ? `+${value / 100}` : "Kein"}</button>)}
          </div>
          <input inputMode="decimal" autoComplete="off" aria-label="Anderes Trinkgeld in Franken" aria-invalid={invalid || undefined} placeholder="Anderer Betrag" value={typedTip} onChange={(event) => setTypedTip(event.target.value)} className="field-input note-input" />
          {invalid && <p role="alert">Gib einen Betrag bis {formatPrice(MAX_TIP)} Franken ein.</p>}
        </section>
      </main>
      <footer className="guest-order-footer">
        <p className="flex items-baseline justify-between" aria-live="polite"><span>{tip ? `Total mit ${formatPrice(tip)} Trinkgeld` : "Total"}</span><strong className="text-3xl font-black">CHF {formatPrice(total)}</strong></p>
        {invalid
          ? <button type="button" className="accent-button" disabled>Trinkgeld prüfen</button>
          : <a href={codeWithAmount(link, total)} className="accent-button" onClick={() => { if (!preview) track("guest_payment_opened", { with_tip: tip > 0 }); }}><Icon name="forward" />Mit TWINT bezahlen</a>}
        <p className="theme-muted text-center">Zeig danach an der Bar die Bestätigung.</p>
      </footer>
    </div>
  );
}
