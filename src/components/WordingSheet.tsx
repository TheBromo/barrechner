"use client";

import { useState, type CSSProperties } from "react";
import { formatPrice } from "@/lib/format";
import { themeVariables } from "@/lib/theme";
import type { BarConfig } from "@/lib/types";
import { WORDINGS, calculatorTexts, type Wording } from "@/lib/wording";
import BillFooter from "./BillFooter";
import { FormPage } from "./EditorSheets";
import { Icon } from "./ui";

const LABELS: Record<Wording | "standard", { title: string; text: string }> = {
  standard: { title: "Hochdeutsch", text: "Schlicht, passt überall" },
  volksfest: { title: "Volksfest", text: "Deutsch wie im Festzelt in Deutschland" },
  dorffest: { title: "Dorffest", text: "Schweizerdeutsch" },
  romandie: { title: "Fête villageoise", text: "Französisch für die Romandie" },
  ticino: { title: "Festa di paese", text: "Italienisch für das Tessin" },
};

/** Total in the preview, in Rappen. */
const SAMPLE_TOTAL = 1850;

const ignore = () => {};

type WordingSheetProps = {
  config: BarConfig;
  /** Receives the chosen wording, or `undefined` for the standard one. */
  onSave: (wording: Wording | undefined) => void;
  onClose: () => void;
};

/** Form in which the owner chooses the language and the wording that the team sees in the calculator. */
export default function WordingSheet({ config, onSave, onClose }: WordingSheetProps) {
  const [wording, setWording] = useState(config.wording);
  const texts = calculatorTexts(wording);
  return (
    <FormPage label="Sprache des Rechners" onClose={onClose} onSubmit={() => onSave(wording)} actions={<button className="primary-button">Speichern</button>}>
      <p>Wie spricht der Rechner mit deinem Team? Deine Getränke bleiben, wie du sie eingetragen hast.</p>
      <div className="card-list" role="radiogroup" aria-label="Sprache des Rechners">
        {([undefined, ...WORDINGS] as const).map((option) => {
          const { title, text } = LABELS[option ?? "standard"];
          return (
            <button key={title} type="button" role="radio" aria-checked={option === wording} onClick={() => setWording(option)}>
              <span className="min-w-0 flex-1"><strong className="block">{title}</strong><span className="muted block">{text}</span></span>
              {option === wording && <Icon name="check" />}
            </button>
          );
        })}
      </div>
      <section className="grid gap-2">
        <h3 className="font-bold">Vorschau</h3>
        {/* These are the real buttons of the bill, but they do nothing here. */}
        <div inert lang={texts.lang} className="bill-preview calculator-theme" style={themeVariables(config.theme.background, config.theme.accent) as CSSProperties}>
          <div className="bill-total"><span>{texts.empty}</span><strong>{formatPrice(SAMPLE_TOTAL)}</strong></div>
          <BillFooter menu={{ ...config, wording }} total={SAMPLE_TOTAL} onDone={ignore} onShowTwint={ignore} />
        </div>
      </section>
    </FormPage>
  );
}
