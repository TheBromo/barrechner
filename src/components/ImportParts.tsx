"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ImportProposal } from "@/lib/bar-import";
import { formatPrice, parsePrice } from "@/lib/format";
import { DEFAULT_SIZE, checkedCategories, countDrinks, generalNotes, pricesToCheck } from "@/lib/menu";
import type { Category } from "@/lib/types";
import { IMPORT_ACCEPT, fileProblem } from "./useMenuImport";
import { Icon, Sheet, Spinner } from "./ui";

/** One button that opens the phone's own chooser for camera, photos and files. */
export function FileButton({ label, onFile, className = "primary-button", disabled = false }: { label: string; onFile: (file: File) => void; className?: string; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  return (
    <>
      {error && <p role="alert" className="form-message error">{error}</p>}
      <button type="button" className={className} disabled={disabled} onClick={() => input.current?.click()}><Icon name="camera" />{label}</button>
      <input ref={input} hidden type="file" accept={IMPORT_ACCEPT} onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        const problem = fileProblem(file);
        setError(problem);
        if (!problem) onFile(file);
      }} />
    </>
  );
}

export const IMPORT_NOTE = "PDF oder Bild bis 10 MB. Mistral AI liest die Datei, danach wird sie gelöscht.";

export function StepHeader({ step, onBack, close = false }: { step?: number; onBack: () => void; close?: boolean }) {
  return (
    <div className="step-header">
      <button type="button" className="icon-button" aria-label={close ? "Schliessen" : "Zurück"} onClick={onBack}><Icon name={close ? "close" : "back"} /></button>
      {step && <div role="progressbar" aria-label={`Schritt ${step} von 4`} aria-valuemin={0} aria-valuemax={4} aria-valuenow={step} className="step-progress">{[1, 2, 3, 4].map((index) => <span key={index} className={index <= step ? "done" : ""} />)}</div>}
      <span className="w-11" />
    </div>
  );
}

export function Reading({ children }: { children?: ReactNode }) {
  return (
    <>
      <main className="screen-body items-center justify-center text-center" role="status">
        <Spinner size={64} />
        <h1 className="screen-title">Deine Karte wird gelesen</h1>
        <p className="muted">Das kann eine Minute oder länger dauern. Lass diese Seite offen.</p>
      </main>
      {children && <div className="screen-actions">{children}</div>}
    </>
  );
}

export function ReadingFailed({ error, onRetry, onFile, children }: { error: string; onRetry: () => void; onFile: (file: File) => void; children: ReactNode }) {
  return (
    <>
      <main className="screen-body justify-center">
        <span className="failed-icon"><Icon name="warning" size={32} /></span>
        <h1 className="screen-title">Die Karte wurde nicht gelesen</h1>
        <p role="alert">{error}</p>
      </main>
      <div className="screen-actions">
        <button type="button" className="primary-button" onClick={onRetry}>Nochmals versuchen</button>
        <FileButton label="Anderes Foto wählen" className="secondary-button" onFile={onFile} />
        {children}
      </div>
    </>
  );
}

function MenuFile({ file, onClose }: { file: File; onClose: () => void }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const created = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- an object URL must be created and released together.
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [file]);
  return (
    <Sheet label="Deine Karte" onClose={onClose}>
      {file.type === "application/pdf"
        ? <a href={url || undefined} target="_blank" rel="noreferrer" className="secondary-button">PDF öffnen</a>
        // eslint-disable-next-line @next/next/no-img-element -- a local file has no remote address to optimise.
        : url && <div className="menu-photo"><img src={url} alt="Deine Karte" /></div>}
      <button type="button" className="primary-button" onClick={onClose}>Zurück zum Preis</button>
    </Sheet>
  );
}

/** Asks about each doubtful price on its own, then shows the whole menu for one confirmation. */
export function MenuCheck({ proposal, file, step, onBack, children }: {
  proposal: ImportProposal;
  file: File | null;
  step?: number;
  onBack: () => void;
  children: (categories: Category[]) => ReactNode;
}) {
  const [queue] = useState(() => pricesToCheck(proposal));
  const [position, setPosition] = useState(0);
  const [editing, setEditing] = useState<string | null>(null);
  const [prices, setPrices] = useState<Record<string, number | null>>({});
  const [input, setInput] = useState<string | null>(null);
  const [showFile, setShowFile] = useState(false);

  const all = new Map(proposal.categories.flatMap((category) => category.items.flatMap((item) => item.variants.map((variant) => [variant.id, { item, variant }] as const))));
  const check = queue[position];
  const currentId = editing ?? check?.variantId;
  const current = currentId ? all.get(currentId) : undefined;

  if (current) {
    const { item, variant } = current;
    const known = prices[variant.id] ?? variant.price;
    const text = input ?? (known === null ? "" : formatPrice(known));
    const price = parsePrice(text);
    const valid = !Number.isNaN(price);
    const settle = (value: number | null) => {
      setPrices((before) => ({ ...before, [variant.id]: value }));
      setInput(null);
      if (editing) setEditing(null);
      else setPosition(position + 1);
    };
    const back = () => {
      setInput(null);
      if (editing) setEditing(null);
      else if (position > 0) setPosition(position - 1);
      else onBack();
    };
    return (
      <>
        <StepHeader step={step} onBack={back} />
        <form className="contents" onSubmit={(event) => { event.preventDefault(); if (valid) settle(price); }}>
          <main className="screen-body">
            <div className="flex items-center justify-between gap-3">
              <h1 className="screen-title">{variant.price === null ? "Welcher Preis?" : "Stimmt der Preis?"}</h1>
              {!editing && queue.length > 1 && <span className="muted shrink-0 font-bold">{position + 1} von {queue.length}</span>}
            </div>
            <div className="price-check">
              <strong className="text-[30px] leading-tight tracking-tight">{item.name}</strong>
              {variant.label !== DEFAULT_SIZE && <span className="muted text-xl">{variant.label}</span>}
              <label>CHF<input key={variant.id} inputMode="decimal" autoComplete="off" aria-label="Preis in Franken" placeholder="?" value={text} onChange={(event) => setInput(event.target.value)} className={known === null ? "missing" : ""} /></label>
              {!editing && <span className="text-[15px] text-[#76501c]">{variant.price === null ? "Kein Preis erkannt" : "Unsicher gelesen"}</span>}
            </div>
            <div className="flex justify-between">
              {file ? <button type="button" className="link-button" onClick={() => setShowFile(true)}><Icon name="image" />{file.type === "application/pdf" ? "Karte ansehen" : "Foto ansehen"}</button> : <span />}
              <button type="button" className="link-button" onClick={() => settle(null)}>Weglassen</button>
            </div>
          </main>
          <div className="screen-actions">
            <button className="primary-button" disabled={!valid}>{!valid ? "Preis eintippen" : price === known ? <><Icon name="check" />{formatPrice(price)} stimmt</> : `${formatPrice(price)} speichern`}</button>
          </div>
        </form>
        {showFile && file && <MenuFile file={file} onClose={() => setShowFile(false)} />}
      </>
    );
  }

  const categories = checkedCategories(proposal, prices);
  const drinks = countDrinks(categories);
  const notes = generalNotes(proposal);
  return (
    <>
      <StepHeader step={step} onBack={() => (queue.length ? setPosition(queue.length - 1) : onBack())} />
      <main className="screen-body">
        <h1 className="screen-title">{drinks === 1 ? "1 Getränk bereit" : `${drinks} Getränke bereit`}</h1>
        {notes.length > 0 && <ul className="import-notes">{notes.map((note, index) => <li key={index}>{note}</li>)}</ul>}
        {proposal.categories.map((category) => (
          <section key={category.id} className="grid gap-2">
            <h2 className="text-lg font-bold">{category.emoji} {category.name}</h2>
            <div className="card-list">
              {category.items.flatMap((item) => item.variants.map((variant) => {
                const price = variant.id in prices ? prices[variant.id] : variant.price;
                return (
                  <button key={variant.id} type="button" onClick={() => { setInput(null); setEditing(variant.id); }}>
                    <span className="min-w-0 flex-1">{item.name}{variant.label !== DEFAULT_SIZE && <span className="muted"> {variant.label}</span>}</span>
                    {price === null ? <span className="muted">Weggelassen</span> : <strong>{formatPrice(price)}</strong>}
                  </button>
                );
              }))}
            </div>
          </section>
        ))}
      </main>
      <div className="screen-actions border-t border-[#dcdad2]">{children(categories)}</div>
    </>
  );
}
