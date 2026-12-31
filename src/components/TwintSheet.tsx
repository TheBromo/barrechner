"use client";

import { useRef, useState } from "react";
import { track } from "@/lib/analytics";
import { MAX_TWINT_CODE_LENGTH, readQrCodes } from "@/lib/twint";
import { FormPage } from "./EditorSheets";
import { TwintQr } from "./TwintCode";
import { Icon } from "./ui";

type TwintSheetProps = {
  /** The stored code, or an empty string. */
  code: string;
  /** Receives the text of the new code, or an empty string to remove it. */
  onSave: (code: string) => void;
  onClose: () => void;
};

/** Form for adding, replacing or removing the TWINT code of a bar. */
export default function TwintSheet({ code: stored, onSave, onClose }: TwintSheetProps) {
  const input = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState(stored);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");

  async function read(file: File) {
    setReading(true);
    setError("");
    let problem = "";
    try {
      const [text, ...others] = await readQrCodes(file);
      if (!text) problem = "Kein Code gefunden. Fotografiere den Code gerade, scharf und aus der Nähe.";
      else if (others.length) problem = "Auf dem Bild sind verschiedene Codes. Fotografiere nur den TWINT-Code.";
      else if (text.length > MAX_TWINT_CODE_LENGTH) problem = "Das ist kein TWINT-Code.";
      else setCode(text);
    } catch {
      problem = "Das Bild konnte nicht geöffnet werden. Nimm ein Foto oder einen Screenshot.";
    }
    setReading(false);
    setError(problem);
    if (problem) track("problem_shown", { message: problem });
  }

  return (
    <FormPage label="TWINT-Code" onClose={onClose} onSubmit={() => { if (code) onSave(code); }}
      onDelete={stored ? () => onSave("") : undefined} deleteLabel="TWINT-Code entfernen"
      actions={<button className="primary-button" disabled={!code || reading}>{code ? "Speichern" : "Code hochladen"}</button>}>
      <p>Dein Team zeigt den Code in der Rechnung. Der Gast scannt ihn und tippt den Betrag selbst ein.</p>
      {code && (
        <div className="grid place-items-center gap-2 rounded-[18px] border border-[#dcdad2] bg-white p-4 text-center">
          <div className="w-58 max-w-full"><TwintQr code={code} /></div>
          <p>Scanne den Code zur Kontrolle mit deiner TWINT-App. Es darf noch kein Betrag eingetragen sein. Sonst zahlt jeder Gast gleich viel.</p>
        </div>
      )}
      <button type="button" className="secondary-button" disabled={reading} onClick={() => input.current?.click()}><Icon name="image" />{reading ? "Wird gelesen…" : code ? "Anderen Code hochladen" : "Foto oder Screenshot wählen"}</button>
      {error && <p role="alert" className="danger-text">{error}</p>}
      <p className="muted">Nimm den Code für Zahlungen vor Ort, bei dem der Gast den Betrag eingibt. Alle mit dem Link zu deinem Rechner können ihn sehen.</p>
      <input ref={input} type="file" hidden accept="image/*" aria-label="Bild mit dem TWINT-Code" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void read(file); }} />
    </FormPage>
  );
}
