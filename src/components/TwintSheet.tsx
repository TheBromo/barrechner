"use client";

import { useRef, useState } from "react";
import { track } from "@/lib/analytics";
import { formatPrice } from "@/lib/format";
import { MAX_TWINT_CODE_LENGTH, parsePaymentLink, paymentLinkWithAmount, readQrCode } from "@/lib/twint";
import type { BarConfig } from "@/lib/types";
import { FormPage } from "./EditorSheets";
import { TwintQr } from "./TwintCode";
import { Icon } from "./ui";

type Twint = Pick<BarConfig, "twintCode" | "twintLink">;

/** Amount in the code that the owner scans as a check. It has Rappen, so that the owner sees whether they arrive. */
const SAMPLE_TOTAL = 550;

type TwintSheetProps = {
  stored: Twint;
  /** Receives the new code or link, or neither to remove TWINT from the bar. */
  onSave: (twint: Twint) => void;
  onClose: () => void;
};

/** Form for the TWINT code or payment link of a bar. A bar uses one of them. */
export default function TwintSheet({ stored, onSave, onClose }: TwintSheetProps) {
  const input = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState(stored.twintCode ?? "");
  const [linkText, setLinkText] = useState(stored.twintLink ?? "");
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");

  const link = parsePaymentLink(linkText);
  const ready = linkText.trim() ? Boolean(link) : Boolean(code);

  async function read(file: File) {
    setReading(true);
    setError("");
    let problem = "";
    try {
      const text = await readQrCode(file);
      if (!text) problem = "Kein Code gefunden. Fotografiere den Code gerade, scharf und aus der Nähe.";
      else if (text.length > MAX_TWINT_CODE_LENGTH) problem = "Das ist kein TWINT-Code.";
      else { setCode(text); setLinkText(""); }
    } catch {
      problem = "Das Bild konnte nicht geöffnet werden. Nimm ein Foto oder einen Screenshot.";
    }
    setReading(false);
    setError(problem);
    if (problem) track("problem_shown", { message: problem });
  }

  return (
    <FormPage label="TWINT" onClose={onClose} onSubmit={() => { if (ready) onSave(link ? { twintLink: link } : { twintCode: code }); }}
      onDelete={stored.twintCode || stored.twintLink ? () => onSave({}) : undefined} deleteLabel="TWINT entfernen"
      actions={<button className="primary-button" disabled={!ready || reading}>{ready ? "Speichern" : linkText.trim() ? "Link prüfen" : "Code oder Link angeben"}</button>}>
      <p>Dein Team zeigt den Code in der Rechnung, und der Gast scannt ihn.</p>
      {ready && (
        <div className="grid place-items-center gap-2 rounded-[18px] border border-[#dcdad2] bg-white p-4 text-center">
          <div className="w-58 max-w-full"><TwintQr code={link ? paymentLinkWithAmount(link, SAMPLE_TOTAL) : code} /></div>
          <p>{link ? `Scanne den Code zur Kontrolle mit der Handykamera. Es muss CHF ${formatPrice(SAMPLE_TOTAL)} erscheinen.` : "Scanne den Code zur Kontrolle mit deiner TWINT-App."}</p>
        </div>
      )}
      <div className="grid gap-2">
        <h3 className="font-bold">Eigener TWINT-Code</h3>
        <p className="muted">Der Gast tippt den Betrag selbst ein. Nimm den Code für Zahlungen vor Ort.</p>
        <button type="button" className="secondary-button" disabled={reading} onClick={() => input.current?.click()}><Icon name="image" />{reading ? "Wird gelesen…" : code ? "Anderen Code hochladen" : "Foto oder Screenshot wählen"}</button>
        {error && <p role="alert" className="danger-text">{error}</p>}
      </div>
      <div className="grid gap-2">
        <label className="field-label">Oder Zahlungslink<input value={linkText} inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={MAX_TWINT_CODE_LENGTH} placeholder="https://pay.raisenow.io/…" onChange={(event) => setLinkText(event.target.value)} aria-invalid={(linkText.trim() !== "" && !link) || undefined} className="field-input" /></label>
        <p className="muted">Damit ist der Betrag bei jeder Bestellung schon eingetragen. Geht mit einem PayLink von RaiseNow oder dem Terminal von Payrexx (endet auf «/vpos»). Du brauchst dort ein eigenes Konto. Kläre vorher, ob du den Link an der Bar verwenden darfst.</p>
      </div>
      <p className="muted">Alle mit dem Link zu deinem Rechner können den Code sehen.</p>
      <input ref={input} type="file" hidden accept="image/*" aria-label="Bild mit dem TWINT-Code" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void read(file); }} />
    </FormPage>
  );
}
