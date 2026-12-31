"use client";

import { Fragment, useRef, useState } from "react";
import { track } from "@/lib/analytics";
import { formatPrice } from "@/lib/format";
import { LINK_PLATFORMS, MAX_TWINT_CODE_LENGTH, codeType, codeWithAmount, linkProvider, parsePaymentLink, readQrCodes, type CodeType } from "@/lib/twint";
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
  { mode: "code", title: "Nur Code zeigen", text: "Der Gast tippt den Betrag selbst ein.", image: "/twint/code.svg", steps: "Das Team zeigt immer den gleichen Code. Der Gast scannt ihn und tippt den Betrag selbst ein. Das Team prüft die Zahlung auf dem Handy des Gasts. Geht mit TWINT QR-Code-Sticker, TWINT Zahlungslink, RaiseNow und Payrexx." },
  { mode: "amount", title: "Code mit Betrag", text: "Der Betrag ist schon eingetragen.", image: "/twint/betrag.svg", steps: "Das Team zeigt einen Code mit dem Betrag. Der Gast scannt ihn und muss nur noch bestätigen. Das Team prüft die Zahlung auf dem Handy des Gasts. Geht mit TWINT Zahlungslink, RaiseNow und Payrexx, nicht mit einem TWINT QR-Code-Sticker." },
  { mode: "order", title: "Bestellung mit Trinkgeld", text: "Der Gast sieht seine Bestellung, kann Trinkgeld geben und bezahlt dann.", image: "/twint/bestellung.svg", steps: "Das Team zeigt einen Code mit der Bestellung. Der Gast scannt ihn, sieht seine Bestellung, gibt Trinkgeld und bezahlt. Das Team prüft die Zahlung auf dem Handy des Gasts. Geht mit TWINT Zahlungslink, RaiseNow und Payrexx, nicht mit einem TWINT QR-Code-Sticker." },
];

const PLATFORM_NAMES: Record<CodeType, string> = {
  sticker: "TWINT QR-Code-Sticker", twint: LINK_PLATFORMS.twint.name, raisenow: LINK_PLATFORMS.raisenow.name, payrexx: LINK_PLATFORMS.payrexx.name, other: "Anderer Code",
};

/** Logos in `public/platforms`. The README names their sources. */
const PLATFORM_LOGOS: Partial<Record<CodeType, string>> = { sticker: "/platforms/twint.svg", twint: "/platforms/twint.svg", raisenow: "/platforms/raisenow.png", payrexx: "/platforms/payrexx.svg" };

/** Links to the platforms that can take an amount, written as "A, B oder C". */
function PlatformLinks() {
  const platforms = Object.values(LINK_PLATFORMS);
  return new Intl.ListFormat("de-CH", { type: "disjunction" }).formatToParts(platforms.map((platform) => platform.name)).map(({ type, value }, index) => (
    type === "literal" ? value : <a key={index} href={platforms.find((platform) => platform.name === value)!.page} target="_blank" rel="noreferrer">{value}</a>
  ));
}

type TwintSheetProps = {
  stored: Twint;
  /** Receives the new code, or nothing to remove TWINT from the bar. */
  onSave: (twint: Twint) => void;
  onClose: () => void;
};

/**
 * Form for payments with TWINT.
 *
 * The owner first sets up the code. The choice of what the guest gets depends on it.
 */
export default function TwintSheet({ stored, onSave, onClose }: TwintSheetProps) {
  const input = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState(stored.twintCode ?? "");
  const [mode, setMode] = useState<Mode>(stored.twintMode ?? "code");
  const [linkText, setLinkText] = useState("");
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");

  const type = codeType(code);
  const takesAmount = linkProvider(code) !== null;
  const flow = MODES.find((option) => option.mode === mode)!;
  const typed = linkText.trim() !== "";

  function applyCode(text: string) {
    setCode(text);
    setLinkText("");
    // The other ways cannot work with this code.
    if (!linkProvider(text)) setMode("code");
  }

  function fail(problem: string) {
    setError(problem);
    track("problem_shown", { message: problem });
  }

  async function read(file: File) {
    setReading(true);
    setError("");
    try {
      const [text, ...others] = await readQrCodes(file);
      if (!text) fail("Kein Code gefunden. Fotografiere den Code gerade, scharf und aus der Nähe.");
      else if (others.length) fail("Auf dem Bild sind verschiedene Codes. Fotografiere nur den TWINT-Code.");
      else if (text.length > MAX_TWINT_CODE_LENGTH) fail("Das ist kein TWINT-Code.");
      else applyCode(text);
    } catch {
      fail("Das Bild konnte nicht geöffnet werden. Nimm ein Foto oder einen Screenshot.");
    }
    setReading(false);
  }

  function submit() {
    if (code) return onSave({ twintCode: code, ...(mode === "code" ? {} : { twintMode: mode }) });
    if (!typed) return;
    const link = parsePaymentLink(linkText);
    if (link) applyCode(link);
    else fail("Diesen Link kennen wir nicht. Es gehen Links von TWINT (go.twint.ch), RaiseNow (pay.raisenow.io) und dem Terminal von Payrexx (endet auf /vpos).");
  }

  return (
    <FormPage label="TWINT" onClose={onClose} onSubmit={submit}
      onDelete={stored.twintCode ? () => onSave({}) : undefined} deleteLabel="TWINT entfernen"
      actions={<button className="primary-button" disabled={reading || (!code && !typed)}>{code ? "Speichern" : typed ? "Link verwenden" : "Zuerst Code einrichten"}</button>}>
      <div className="twint-setup">
        <section aria-labelledby="twint-code-title">
          <div className="flex min-h-11 items-center justify-between gap-3">
            <h3 id="twint-code-title" className="text-xl font-bold">1. Code einrichten</h3>
            {code && <button type="button" className="link-button" onClick={() => { setCode(""); setError(""); }}>Ändern</button>}
          </div>
          {code ? (
            <div role="status" className="platform-card">
              {/* eslint-disable-next-line @next/next/no-img-element -- small logos gain nothing from the image optimizer. */}
              <span className="platform-sign">{PLATFORM_LOGOS[type] ? <img src={PLATFORM_LOGOS[type]} alt="" className="h-full w-full" /> : <Icon name="info" />}</span>
              <span className="platform-name"><span className="muted block">Erkannt</span><strong>{PLATFORM_NAMES[type].split(" ").map((word) => <Fragment key={word}><span className="whitespace-nowrap">{word}</span> </Fragment>)}</strong></span>
            </div>
          ) : <>
            <button type="button" className="secondary-button" disabled={reading} onClick={() => input.current?.click()}><Icon name="camera" />{reading ? "Wird gelesen…" : "Code fotografieren oder Bild wählen"}</button>
            <label className="field-label">Oder Zahlungslink einfügen<input value={linkText} inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={MAX_TWINT_CODE_LENGTH} placeholder="https://…" onChange={(event) => { setLinkText(event.target.value); setError(""); }} className="field-input" /></label>
          </>}
          {code && type === "other" && <p>Wir kennen diesen Code nicht. Prüfe, ob es der TWINT-Code deiner Bar ist.</p>}
          {error && <p role="alert" className="danger-text">{error}</p>}
        </section>
        <section aria-labelledby="twint-flow-title">
          <h3 id="twint-flow-title" className="text-xl font-bold">2. Ablauf wählen</h3>
          {!code && <p className="muted">Welche Abläufe gehen, hängt von deinem Code ab.</p>}
          <fieldset className="card-list option-list">
            <legend className="sr-only">Wie bezahlt der Gast?</legend>
            {MODES.map((option) => {
              const blocked = Boolean(code) && option.mode !== "code" && !takesAmount;
              return (
                <label key={option.mode} data-disabled={!code || blocked || undefined}>
                  <input type="radio" name="twint-mode" disabled={!code || blocked} checked={Boolean(code) && mode === option.mode} onChange={() => setMode(option.mode)} />
                  <span>
                    <strong className="block">{option.title}</strong>
                    <span className="muted block">{!blocked ? option.text : type === "sticker" ? "Beim QR-Code-Sticker können wir keinen Betrag eintragen." : "Bei diesem Code können wir keinen Betrag eintragen."}</span>
                  </span>
                </label>
              );
            })}
          </fieldset>
          {code && !takesAmount && <p className="muted platform-links">Für die anderen Abläufe brauchst du einen Zahlungslink: <PlatformLinks />.</p>}
          {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG gains nothing from the image optimizer. */}
          {code && <img src={flow.image} alt={flow.steps} width={350} height={368} className="mx-auto mt-4 h-auto w-full max-w-90" />}
        </section>
        {code && <section aria-labelledby="twint-check-title">
          <h3 id="twint-check-title" className="text-xl font-bold">3. Code prüfen</h3>
          <div className="grid place-items-center gap-4 rounded-[18px] border border-[#dcdad2] bg-white p-6 text-center">
            <div className="w-58 max-w-full"><TwintQr code={mode === "code" ? code : codeWithAmount(code, SAMPLE_TOTAL)} /></div>
            <p>Scanne ihn mit der {scannerFor(code)}. {mode === "code"
              ? "Es darf noch kein Betrag eingetragen sein. Sonst zahlt jeder Gast gleich viel."
              : `Es muss CHF ${formatPrice(SAMPLE_TOTAL)} erscheinen. Wenn nicht, wähle «Nur Code zeigen».`}</p>
          </div>
          <p className="muted">Alle mit dem Link zu deinem Rechner können den Code sehen.{takesAmount && " Kläre mit dem Anbieter, ob du den Zahlungslink an der Bar verwenden darfst."}</p>
        </section>}
      </div>
      <input ref={input} type="file" hidden accept="image/*" aria-label="Bild mit dem TWINT-Code" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void read(file); }} />
    </FormPage>
  );
}
