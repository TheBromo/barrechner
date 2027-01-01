"use client";

import { useState, type CSSProperties } from "react";
import { BILL_OPTIONS, type BillOption } from "@/lib/bill";
import { formatPrice } from "@/lib/format";
import { themeVariables } from "@/lib/theme";
import type { BarConfig } from "@/lib/types";
import { calculatorTexts, type CalculatorTexts } from "@/lib/wording";
import BillFooter from "./BillFooter";
import { FormPage } from "./EditorSheets";

/** Explains each option. The buttons are quoted in the wording that the team sees. */
const describe = (texts: CalculatorTexts): Record<BillOption, { title: string; text: string }> => ({
  cash: { title: "Bar", text: `Knopf «${texts.paid.cash}»` },
  change: { title: "Rückgeld", text: "Noten und Münzen antippen, Rückgeld ablesen" },
  card: { title: "Karte", text: `Knopf «${texts.paid.card}»` },
  twint: { title: "TWINT", text: `Knopf «${texts.showTwint}»` },
});

/** Total in the preview, in Rappen. */
const SAMPLE_TOTAL = 1850;

const ignore = () => {};

type BillOptionsSheetProps = {
  config: BarConfig;
  /** Receives the parts of the bill that the team does not see. */
  onSave: (hidden: BillOption[]) => void;
  onClose: () => void;
};

/** Form in which the owner chooses what the team sees in the bill. */
export default function BillOptionsSheet({ config, onSave, onClose }: BillOptionsSheetProps) {
  const [hidden, setHidden] = useState<BillOption[]>(config.hiddenInBill ?? []);
  const descriptions = describe(calculatorTexts(config.wording));
  const shows = (option: BillOption) => !hidden.includes(option);
  // The change belongs to cash, and TWINT needs a code.
  const offered = BILL_OPTIONS.filter((option) => (option === "change" ? shows("cash") : option !== "twint" || config.twintCode));
  const payable = offered.some((option) => option !== "change" && shows(option));
  return (
    <FormPage label="Rechnung anpassen" onClose={onClose} onSubmit={() => { if (payable) onSave(hidden); }}
      actions={<button className="primary-button" disabled={!payable}>{payable ? "Speichern" : "Mindestens eine Zahlungsart wählen"}</button>}>
      <p>Was sieht dein Team in der Rechnung?</p>
      <div className="card-list">
        {offered.map((option) => (
          <button key={option} type="button" role="switch" aria-checked={shows(option)} onClick={() => setHidden(shows(option) ? [...hidden, option] : hidden.filter((other) => other !== option))}>
            <span className="min-w-0 flex-1"><strong className="block">{descriptions[option].title}</strong><span className="muted block">{descriptions[option].text}</span></span>
            <span className="switch" aria-hidden="true"><span /></span>
          </button>
        ))}
      </div>
      {!config.twintCode && <p className="muted">TWINT erscheint hier, sobald du einen TWINT-Code hinzugefügt hast.</p>}
      {payable && (
        <section className="grid gap-2">
          <h3 className="font-bold">Vorschau</h3>
          {/* These are the real buttons of the bill, but they do nothing here. */}
          <div inert className="bill-preview calculator-theme" style={themeVariables(config.theme.background, config.theme.accent) as CSSProperties}>
            <div className="bill-total"><strong>{formatPrice(SAMPLE_TOTAL)}</strong></div>
            <BillFooter menu={{ twintCode: config.twintCode, hiddenInBill: hidden, wording: config.wording }} total={SAMPLE_TOTAL} onDone={ignore} onShowTwint={ignore} />
          </div>
        </section>
      )}
    </FormPage>
  );
}
