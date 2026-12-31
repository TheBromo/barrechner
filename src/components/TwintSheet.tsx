"use client";

import { useEffect, useRef, useState } from "react";
import { track } from "@/lib/analytics";
import { formatPrice } from "@/lib/format";
import { MAX_TWINT_CODE_LENGTH, codeType, codeWithAmount, linkProvider, type CodeType, parsePaymentLink, readQrCodes } from "@/lib/twint";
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
  { mode: "code", title: "Nur Code zeigen", text: "Der Gast tippt den Betrag selbst ein.", image: "/twint/code.svg", steps: "Das Team zeigt immer den gleichen Code. Der Gast scannt ihn und tippt den Betrag selbst ein. Das Team prüft die Zahlung auf dem Handy des Gasts. Geht mit einem TWINT-Code und mit einem Zahlungslink." },
  { mode: "amount", title: "Code mit Betrag", text: "Der Betrag ist schon eingetragen.", image: "/twint/betrag.svg", steps: "Das Team zeigt einen Code mit dem Betrag. Der Gast scannt ihn und muss nur noch bestätigen. Das Team prüft die Zahlung auf dem Handy des Gasts. Geht nur mit einem Zahlungslink, nicht mit einem TWINT-Code." },
  { mode: "order", title: "Bestellung mit Trinkgeld", text: "Der Gast sieht seine Bestellung, kann Trinkgeld geben und bezahlt dann.", image: "/twint/bestellung.svg", steps: "Das Team zeigt einen Code mit der Bestellung. Der Gast scannt ihn, sieht seine Bestellung, gibt Trinkgeld und bezahlt. Das Team prüft die Zahlung auf dem Handy des Gasts. Geht nur mit einem Zahlungslink, nicht mit einem TWINT-Code." },
];

const LINK_TEXT = "Damit gehen alle drei Möglichkeiten.";

/** What the owner reads about a recognised code. */
const CODE_TYPES: Record<CodeType, { name: string; text: string }> = {
  twint: { name: "Zahlungslink von TWINT", text: LINK_TEXT },
  raisenow: { name: "Zahlungslink von RaiseNow", text: LINK_TEXT },
  payrexx: { name: "Zahlungslink von Payrexx", text: LINK_TEXT },
  code: { name: "TWINT-Code", text: "Damit geht «Nur Code zeigen». Der Rechner kann hier keinen Betrag eintragen." },
  other: { name: "Anderer Code", text: "Wir kennen diese Art nicht. Prüfe, ob es der TWINT-Code deiner Bar ist. Damit geht nur «Nur Code zeigen»." },
};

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

  // On a small phone, the result can be outside the visible part of the form.
  useEffect(() => {
    if (picturesRead) result.current?.scrollIntoView?.({ block: "center" });
  }, [picturesRead]);

  const flow = MODES.find((option) => option.mode === mode)!;
  const needsLink = mode !== "code";
  const linkInvalid = linkText.trim() !== "" && !parsePaymentLink(linkText);
  const type = codeType(code);
  const isLink = type !== "code" && type !== "other";
  const recognised = Boolean(code) && !linkInvalid;
  const usable = recognised && (!needsLink || isLink);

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
      else {
        setCode(text);
        setLinkText("");
        // The other ways cannot work with this code.
        if (!linkProvider(text)) setMode("code");
      }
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
      <div className="grid gap-3">
        <button type="button" className="secondary-button" disabled={reading} onClick={() => input.current?.click()}><Icon name="camera" />{reading ? "Wird gelesen…" : code ? "Anderen Code fotografieren" : "Code fotografieren oder Bild wählen"}</button>
        <label className="field-label">Oder Zahlungslink einfügen<input value={linkText} inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={MAX_TWINT_CODE_LENGTH} placeholder="https://…" onChange={(event) => changeLink(event.target.value)} aria-invalid={linkInvalid || undefined} className="field-input" /></label>
        {linkInvalid && <p role="status">Diesen Link kennen wir nicht. Es gehen Links von TWINT (go.twint.ch), RaiseNow (pay.raisenow.io) und dem Terminal von Payrexx (endet auf /vpos).</p>}
        <div ref={result} className="empty:hidden">
          {error && <p role="alert" className="danger-text">{error}</p>}
          {!error && recognised && !reading && (
            <div role="status" className="recognised-code">
              <Icon name={type === "other" ? "info" : "check"} />
              <div><strong className="block">Erkannt: {CODE_TYPES[type].name}</strong><p>{CODE_TYPES[type].text}</p></div>
            </div>
          )}
        </div>
      </div>
      <fieldset className="card-list option-list">
        <legend className="sr-only">Wie bezahlt der Gast?</legend>
        {MODES.map((option) => {
          const works = option.mode === "code" || (recognised && isLink);
          return (
            <label key={option.mode}>
              <input type="radio" name="twint-mode" checked={mode === option.mode} onChange={() => { setMode(option.mode); setError(""); }} />
              <span>
                <strong className="block">{option.title}</strong><span className="muted block">{option.text}</span>
                <span className="option-mark" data-works={recognised ? works : undefined}>{recognised && <Icon name={works ? "check" : "close"} />}{!works ? "Braucht einen Zahlungslink" : recognised ? "Geht mit deinem Code" : "Geht mit TWINT-Code oder Zahlungslink"}</span>
              </span>
            </label>
          );
        })}
      </fieldset>
      {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG gains nothing from the image optimizer. */}
      <img src={flow.image} alt={flow.steps} width={350} height={302} className="mx-auto h-auto w-full max-w-90" />
      {usable && (
        <div className="grid place-items-center gap-2 rounded-[18px] border border-[#dcdad2] bg-white p-4 text-center">
          <div className="w-58 max-w-full"><TwintQr code={needsLink ? codeWithAmount(code, SAMPLE_TOTAL) : code} /></div>
          <p>Scanne den Code zur Kontrolle mit der {scannerFor(code)}. {needsLink
            ? `Es muss CHF ${formatPrice(SAMPLE_TOTAL)} erscheinen. Wenn nicht, wähle «Nur Code zeigen».`
            : "Es darf noch kein Betrag eingetragen sein. Sonst zahlt jeder Gast gleich viel."}</p>
        </div>
      )}
      {isLink && <p className="muted">Kläre mit dem Anbieter, ob du den Link an der Bar verwenden darfst.</p>}
      <p className="muted">Alle mit dem Link zu deinem Rechner können den Code sehen.</p>
      <input ref={input} type="file" hidden accept="image/*" aria-label="Bild mit dem TWINT-Code" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void read(file); }} />
    </FormPage>
  );
}
