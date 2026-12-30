"use client";

import { useRef, useState } from "react";
import { track } from "@/lib/analytics";
import { formatPrice } from "@/lib/format";
import { MAX_TWINT_CODE_LENGTH, codeWithAmount, readQrCode, takesAmount } from "@/lib/twint";
import type { BarConfig } from "@/lib/types";
import { FormPage } from "./EditorSheets";
import { TwintQr } from "./TwintCode";
import { Icon } from "./ui";

type Twint = Pick<BarConfig, "twintCode" | "twintAmount">;

/** Amount in the code that the owner scans as a check. It has Rappen, so that the owner sees whether they arrive. */
const SAMPLE_TOTAL = 550;

type TwintSheetProps = {
  stored: Twint;
  /** Receives the new code, or nothing to remove TWINT from the bar. */
  onSave: (twint: Twint) => void;
  onClose: () => void;
};

/** Form for adding, replacing or removing the TWINT code of a bar. */
export default function TwintSheet({ stored, onSave, onClose }: TwintSheetProps) {
  const input = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState(stored.twintCode ?? "");
  // Turned on for a new code that supports it. The owner checks it by scanning the sample.
  const [amountWanted, setAmountWanted] = useState(stored.twintCode ? stored.twintAmount === true : true);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");

  const canHaveAmount = takesAmount(code);
  const withAmount = canHaveAmount && amountWanted;

  async function read(file: File) {
    setReading(true);
    setError("");
    let problem = "";
    try {
      const text = await readQrCode(file);
      if (!text) problem = "Kein Code gefunden. Fotografiere den Code gerade, scharf und aus der Nähe.";
      else if (text.length > MAX_TWINT_CODE_LENGTH) problem = "Das ist kein TWINT-Code.";
      else { setCode(text); setAmountWanted(true); }
    } catch {
      problem = "Das Bild konnte nicht geöffnet werden. Nimm ein Foto oder einen Screenshot.";
    }
    setReading(false);
    setError(problem);
    if (problem) track("problem_shown", { message: problem });
  }

  return (
    <FormPage label="TWINT-Code" onClose={onClose} onSubmit={() => { if (code) onSave({ twintCode: code, ...(withAmount ? { twintAmount: true } : {}) }); }}
      onDelete={stored.twintCode ? () => onSave({}) : undefined} deleteLabel="TWINT-Code entfernen"
      actions={<button className="primary-button" disabled={!code || reading}>{code ? "Speichern" : "Code hochladen"}</button>}>
      <p>Dein Team zeigt den Code in der Rechnung, und der Gast scannt ihn.</p>
      {code && (
        <div className="grid place-items-center gap-2 rounded-[18px] border border-[#dcdad2] bg-white p-4 text-center">
          <div className="w-58 max-w-full"><TwintQr code={withAmount ? codeWithAmount(code, SAMPLE_TOTAL) : code} /></div>
          <p>{withAmount
            ? `Scanne den Code mit deiner TWINT-App. Es muss CHF ${formatPrice(SAMPLE_TOTAL)} erscheinen. Wenn nicht, schalte «Betrag eintragen» aus.`
            : "Scanne den Code zur Kontrolle mit deiner TWINT-App. Der Gast tippt den Betrag selbst ein."}</p>
        </div>
      )}
      {canHaveAmount && (
        <div className="card-list">
          <button type="button" role="switch" aria-checked={amountWanted} onClick={() => setAmountWanted(!amountWanted)}><strong className="flex-1">Betrag eintragen</strong><span className="switch" aria-hidden="true"><span /></span></button>
        </div>
      )}
      <button type="button" className="secondary-button" disabled={reading} onClick={() => input.current?.click()}><Icon name="image" />{reading ? "Wird gelesen…" : code ? "Anderen Code hochladen" : "Foto oder Screenshot wählen"}</button>
      {error && <p role="alert" className="danger-text">{error}</p>}
      <p className="muted">Nimm den Code, den du von TWINT für Zahlungen vor Ort hast, ohne festen Betrag. Alle mit dem Link zu deinem Rechner können ihn sehen.</p>
      <input ref={input} type="file" hidden accept="image/*" aria-label="Bild mit dem TWINT-Code" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void read(file); }} />
    </FormPage>
  );
}
