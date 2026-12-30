"use client";

import { useRef, useState } from "react";
import { track } from "@/lib/analytics";
import { formatPrice } from "@/lib/format";
import { MAX_TWINT_CODE_LENGTH, codeWithAmount, linkProvider, parsePaymentLink, readQrCode } from "@/lib/twint";
import type { BarConfig } from "@/lib/types";
import { FormPage } from "./EditorSheets";
import { TwintQr, scannerFor } from "./TwintCode";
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

/** Form for the TWINT code of a bar. The owner uploads a picture of it or pastes a payment link. */
export default function TwintSheet({ stored, onSave, onClose }: TwintSheetProps) {
  const input = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState(stored.twintCode ?? "");
  // Turned on for a new code that supports it. The owner checks it by scanning the sample.
  const [amountWanted, setAmountWanted] = useState(stored.twintCode ? stored.twintAmount === true : true);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");

  const [linkText, setLinkText] = useState("");
  const linkInvalid = linkText.trim() !== "" && !parsePaymentLink(linkText);
  const canHaveAmount = linkProvider(code) !== null;
  const withAmount = canHaveAmount && amountWanted;

  function choose(text: string) {
    setCode(text);
    setAmountWanted(true);
  }

  function changeLink(text: string) {
    setLinkText(text);
    setError("");
    const link = parsePaymentLink(text);
    if (link) choose(link);
  }

  async function read(file: File) {
    setReading(true);
    setError("");
    let problem = "";
    try {
      const text = await readQrCode(file);
      if (!text) problem = "Kein Code gefunden. Fotografiere den Code gerade, scharf und aus der Nähe.";
      else if (text.length > MAX_TWINT_CODE_LENGTH) problem = "Das ist kein TWINT-Code.";
      else { choose(text); setLinkText(""); }
    } catch {
      problem = "Das Bild konnte nicht geöffnet werden. Nimm ein Foto oder einen Screenshot.";
    }
    setReading(false);
    setError(problem);
    if (problem) track("problem_shown", { message: problem });
  }

  return (
    <FormPage label="TWINT-Code" onClose={onClose} onSubmit={() => { if (code && !linkInvalid) onSave({ twintCode: code, ...(withAmount ? { twintAmount: true } : {}) }); }}
      onDelete={stored.twintCode ? () => onSave({}) : undefined} deleteLabel="TWINT-Code entfernen"
      actions={<button className="primary-button" disabled={!code || linkInvalid || reading}>{linkInvalid ? "Link prüfen" : code ? "Speichern" : "Code oder Link angeben"}</button>}>
      <p>Dein Team zeigt den Code in der Rechnung, und der Gast scannt ihn.</p>
      {code && !linkInvalid && (
        <div className="grid place-items-center gap-2 rounded-[18px] border border-[#dcdad2] bg-white p-4 text-center">
          <div className="w-58 max-w-full"><TwintQr code={withAmount ? codeWithAmount(code, SAMPLE_TOTAL) : code} /></div>
          <p>{withAmount
            ? `Scanne den Code mit der ${scannerFor(code)}. Es muss CHF ${formatPrice(SAMPLE_TOTAL)} erscheinen. Wenn nicht, schalte «Betrag eintragen» aus.`
            : `Scanne den Code zur Kontrolle mit der ${scannerFor(code)}. Der Gast tippt den Betrag selbst ein.`}</p>
        </div>
      )}
      {canHaveAmount && !linkInvalid && (
        <div className="card-list">
          <button type="button" role="switch" aria-checked={amountWanted} onClick={() => setAmountWanted(!amountWanted)}><strong className="flex-1">Betrag eintragen</strong><span className="switch" aria-hidden="true"><span /></span></button>
        </div>
      )}
      <button type="button" className="secondary-button" disabled={reading} onClick={() => input.current?.click()}><Icon name="image" />{reading ? "Wird gelesen…" : code ? "Anderen Code hochladen" : "Foto oder Screenshot wählen"}</button>
      {error && <p role="alert" className="danger-text">{error}</p>}
      <label className="field-label">Oder Zahlungslink einfügen<input value={linkText} inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={MAX_TWINT_CODE_LENGTH} placeholder="https://…" onChange={(event) => changeLink(event.target.value)} aria-invalid={linkInvalid || undefined} className="field-input" /></label>
      <p className="muted">Mit einem Zahlungslink ist der Betrag schon eingetragen. Das geht mit TWINT (go.twint.ch), RaiseNow (pay.raisenow.io) und dem Terminal von Payrexx (endet auf /vpos). Kläre mit dem Anbieter, ob du den Link an der Bar verwenden darfst.</p>
      <p className="muted">Ein TWINT-Code darf keinen festen Betrag haben. Alle mit dem Link zu deinem Rechner können ihn sehen.</p>
      <input ref={input} type="file" hidden accept="image/*" aria-label="Bild mit dem TWINT-Code" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void read(file); }} />
    </FormPage>
  );
}
