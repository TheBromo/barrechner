"use client";

import { useEffect, useRef, useState } from "react";
import { track } from "@/lib/analytics";
import { formatPrice } from "@/lib/format";
import { MAX_TWINT_CODE_LENGTH, codeWithAmount, linkProvider, parsePaymentLink, readQrCodes } from "@/lib/twint";
import type { BarConfig } from "@/lib/types";
import { FormPage } from "./EditorSheets";
import { TwintQr, scannerFor } from "./TwintCode";
import { Icon } from "./ui";

type Twint = Pick<BarConfig, "twintCode" | "twintMode">;

/** Amount in the code that the owner scans as a check. It has Rappen, so that the owner sees whether they arrive. */
const SAMPLE_TOTAL = 550;

type Mode = "code" | "amount" | "order";

/** `image` is a drawing in `public/twint` that shows the steps of the payment, described by `steps`. */
const MODES: { mode: Mode; title: string; text: string; image: string; steps: string }[] = [
  { mode: "code", title: "Nur Code zeigen", text: "Der Gast tippt den Betrag selbst ein.", image: "/twint/code.svg", steps: "Das Team zeigt immer den gleichen Code. Der Gast scannt ihn und tippt den Betrag selbst ein. Das Team prüft die Zahlung auf dem Handy des Gasts." },
  { mode: "amount", title: "Code mit Betrag", text: "Der Betrag ist schon eingetragen.", image: "/twint/betrag.svg", steps: "Das Team zeigt einen Code mit dem Betrag. Der Gast scannt ihn und muss nur noch bestätigen. Das Team prüft die Zahlung auf dem Handy des Gasts." },
  { mode: "order", title: "Bestellung mit Trinkgeld", text: "Der Gast sieht seine Bestellung, kann Trinkgeld geben und bezahlt dann.", image: "/twint/bestellung.svg", steps: "Das Team zeigt einen Code mit der Bestellung. Der Gast scannt ihn, sieht seine Bestellung, gibt Trinkgeld und bezahlt. Das Team prüft die Zahlung auf dem Handy des Gasts." },
];

type TwintSheetProps = {
  stored: Twint;
  /** Receives the new code, or nothing to remove TWINT from the bar. */
  onSave: (twint: Twint) => void;
  onClose: () => void;
};

/** Form for payments with TWINT. The owner chooses what the guest gets and provides a code or a payment link. */
export default function TwintSheet({ stored, onSave, onClose }: TwintSheetProps) {
  const input = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<Mode>(stored.twintMode ?? "code");
  const [code, setCode] = useState(stored.twintCode ?? "");
  const [linkText, setLinkText] = useState("");
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const result = useRef<HTMLDivElement>(null);
  const [picturesRead, setPicturesRead] = useState(0);

  // The result appears below the button, where a phone would not show it.
  useEffect(() => {
    if (picturesRead) result.current?.scrollIntoView?.({ block: "center" });
  }, [picturesRead]);

  const flow = MODES.find((option) => option.mode === mode)!;
  const needsLink = mode !== "code";
  const linkInvalid = needsLink && linkText.trim() !== "" && !parsePaymentLink(linkText);
  const isLink = linkProvider(code) !== null;
  const usable = Boolean(code) && !linkInvalid && (!needsLink || isLink);

  function changeLink(text: string) {
    setLinkText(text);
    setError("");
    const link = parsePaymentLink(text);
    if (link) setCode(link);
  }

  async function read(file: File) {
    setReading(true);
    setError("");
    let problem = "";
    try {
      const [text, ...others] = await readQrCodes(file);
      if (!text) problem = "Kein Code gefunden. Fotografiere den Code gerade, scharf und aus der Nähe.";
      else if (others.length) problem = "Auf dem Bild sind verschiedene Codes. Fotografiere nur den TWINT-Code.";
      else if (text.length > MAX_TWINT_CODE_LENGTH) problem = "Das ist kein TWINT-Code.";
      else { setCode(text); setLinkText(""); }
    } catch {
      problem = "Das Bild konnte nicht geöffnet werden. Nimm ein Foto oder einen Screenshot.";
    }
    setReading(false);
    setError(problem);
    setPicturesRead((count) => count + 1);
    if (problem) track("problem_shown", { message: problem });
  }

  return (
    <FormPage label="TWINT" onClose={onClose} onSubmit={() => { if (usable) onSave({ twintCode: code, ...(mode === "code" ? {} : { twintMode: mode }) }); }}
      onDelete={stored.twintCode ? () => onSave({}) : undefined} deleteLabel="TWINT entfernen"
      actions={<button className="primary-button" disabled={!usable || reading}>{linkInvalid ? "Link prüfen" : usable ? "Speichern" : needsLink ? "Zahlungslink angeben" : "Code hochladen"}</button>}>
      <fieldset className="card-list option-list">
        <legend className="sr-only">Wie bezahlt der Gast?</legend>
        {MODES.map((option) => (
          <label key={option.mode}>
            <input type="radio" name="twint-mode" checked={mode === option.mode} onChange={() => { setMode(option.mode); setError(""); }} />
            <span><strong className="block">{option.title}</strong><span className="muted">{option.text}</span></span>
          </label>
        ))}
      </fieldset>
      {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG gains nothing from the image optimizer. */}
      <img src={flow.image} alt={flow.steps} width={350} height={256} className="mx-auto h-auto w-full max-w-90" />
      {needsLink && <>
        <label className="field-label">Zahlungslink<input value={linkText} inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={MAX_TWINT_CODE_LENGTH} placeholder={isLink ? "Anderen Link einfügen" : "https://…"} onChange={(event) => changeLink(event.target.value)} aria-invalid={linkInvalid || undefined} className="field-input" /></label>
        <p className="muted">Geht mit Links von TWINT (go.twint.ch), RaiseNow (pay.raisenow.io) und dem Terminal von Payrexx (endet auf /vpos). Kläre mit dem Anbieter, ob du den Link an der Bar verwenden darfst.</p>
      </>}
      <button type="button" className="secondary-button" disabled={reading} onClick={() => input.current?.click()}><Icon name="camera" />{reading ? "Wird gelesen…" : needsLink ? "Oder Code des Links fotografieren" : code ? "Anderen Code fotografieren" : "Code fotografieren oder Bild wählen"}</button>
      <div ref={result} className="grid gap-4 empty:hidden">
        {error && <p role="alert" className="danger-text">{error}</p>}
        {!error && needsLink && code && !isLink && !reading && (
          <div role="status" className="grid gap-3">
            <p>Dein Code ist gelesen, aber er ist kein Zahlungslink. Der Rechner kann den Betrag nicht eintragen. Füge oben einen Zahlungslink ein oder zeige nur den Code.</p>
            <button type="button" className="secondary-button" onClick={() => setMode("code")}>Nur Code zeigen</button>
          </div>
        )}
        {usable && (
          <div className="grid place-items-center gap-2 rounded-[18px] border border-[#dcdad2] bg-white p-4 text-center">
            <div className="w-58 max-w-full"><TwintQr code={needsLink ? codeWithAmount(code, SAMPLE_TOTAL) : code} /></div>
            <p>{needsLink
              ? `Scanne den Code zur Kontrolle mit der ${scannerFor(code)}. Es muss CHF ${formatPrice(SAMPLE_TOTAL)} erscheinen. Wenn nicht, wähle «Nur Code zeigen».`
              : `Scanne den Code zur Kontrolle mit der ${scannerFor(code)}.${isLink ? " Er enthält einen Zahlungslink, damit gehen auch die anderen beiden Möglichkeiten." : ""}`}</p>
          </div>
        )}
      </div>
      <p className="muted">Der Code darf keinen festen Betrag haben. Alle mit dem Link zu deinem Rechner können ihn sehen.</p>
      <input ref={input} type="file" hidden accept="image/*" aria-label="Bild mit dem TWINT-Code" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void read(file); }} />
    </FormPage>
  );
}
