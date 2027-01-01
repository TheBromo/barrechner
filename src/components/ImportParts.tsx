"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { IMPORT_MIME_TYPES, MAX_IMPORT_BYTES, MAX_IMPORT_FILES, isImportMimeType, type ImportProposal } from "@/lib/bar-import";
import { formatPrice, parsePrice } from "@/lib/format";
import { DEFAULT_SIZE, buildCategories, findUncertainVariantIds } from "@/lib/menu";
import type { Category } from "@/lib/types";
import { Icon, Sheet, Spinner } from "./ui";

type FileButtonProps = {
  label: string;
  /** Called with at least one file. All files have an accepted type and size. */
  onFiles: (files: File[]) => void;
  /** Number of files that were chosen before and count towards the limit. */
  chosen?: number;
  className?: string;
  disabled?: boolean;
};

/**
 * A button for choosing the files of the menu.
 *
 * It opens the file chooser of the device, which offers the camera on phones. If a file has the wrong
 * type or is too large, or if there are too many files, an error appears above the button.
 */
export function FileButton({ label, onFiles, chosen = 0, className = "primary-button", disabled = false }: FileButtonProps) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  return (
    <>
      {error && <p role="alert" className="form-message error">{error}</p>}
      <button type="button" className={className} disabled={disabled} onClick={() => input.current?.click()}><Icon name="camera" />{label}</button>
      <input ref={input} hidden multiple type="file" accept={IMPORT_MIME_TYPES.join(",")} onChange={(event) => {
        // Resetting the input empties its list of files, so the list is copied first.
        const files = [...event.target.files ?? []];
        event.target.value = "";
        if (!files.length) return;
        const tooLarge = files.find((file) => file.size > MAX_IMPORT_BYTES);
        const problem = !files.every((file) => isImportMimeType(file.type)) ? "Erlaubt sind PDF, PNG, JPEG und WebP."
          : tooLarge ? (files.length === 1 ? "Die Datei ist grösser als 10 MB." : `«${tooLarge.name}» ist grösser als 10 MB.`)
            : chosen + files.length > MAX_IMPORT_FILES ? `Höchstens ${MAX_IMPORT_FILES} Dateien sind möglich.` : "";
        setError(problem);
        if (!problem) onFiles(files);
      }} />
    </>
  );
}

/** Tells the owner which files are accepted and what happens to them. */
export const IMPORT_NOTE = "PDF oder Bilder bis je 10 MB. Mistral AI liest die Dateien, danach löschen wir sie.";

/** Header with a back button. Pass `step` (1 to 4) to show the progress of the setup. */
export function StepHeader({ step, onBack }: { step?: number; onBack: () => void }) {
  return (
    <div className="step-header">
      <button type="button" className="icon-button" aria-label="Zurück" onClick={onBack}><Icon name="back" /></button>
      {step && <div role="progressbar" aria-label={`Schritt ${step} von 4`} aria-valuemin={0} aria-valuemax={4} aria-valuenow={step} className="step-progress">{[1, 2, 3, 4].map((index) => <span key={index} className={index <= step ? "done" : ""} />)}</div>}
      <span className="w-11" />
    </div>
  );
}

/** Shown while the menu is being read. */
export function ImportProgress() {
  return (
    <main className="screen-body items-center justify-center text-center" role="status">
      <Spinner size={64} />
      <h1 className="screen-title">Deine Karte wird gelesen</h1>
      <p className="muted">Das kann eine Minute oder länger dauern. Lass diese Seite offen.</p>
    </main>
  );
}

/** Shown when the menu could not be read. The owner can try again, choose other files or use the options in `children`. */
export function ImportFailed({ error, onRetry, onFiles, children }: { error: string; onRetry: () => void; onFiles: (files: File[]) => void; children: ReactNode }) {
  return (
    <>
      <main className="screen-body justify-center">
        <span className="failed-icon"><Icon name="warning" size={32} /></span>
        <h1 className="screen-title">Die Karte wurde nicht gelesen</h1>
        <p role="alert">{error}</p>
      </main>
      <div className="screen-actions">
        <button type="button" className="primary-button" onClick={onRetry}>Nochmals versuchen</button>
        <FileButton label="Andere Fotos wählen" className="secondary-button" onFiles={onFiles} />
        {children}
      </div>
    </>
  );
}

const isPdf = (file: File) => file.type === "application/pdf";

/**
 * Tells whether the owner should check the chosen files with {@link MenuPages} before they are read.
 *
 * A phone camera delivers only one photo at a time, so a photo may be just the first page. A single PDF
 * already holds the whole menu.
 */
export const mayMissPages = (files: File[]) => !(files.length === 1 && isPdf(files[0]));

/** Creates an address for showing a local file. It is empty during the first render. */
function useFileUrl(file: File): string {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const created = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the object URL must be created and released in the same effect.
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [file]);
  return url;
}

function PageThumbnail({ file }: { file: File }) {
  const url = useFileUrl(file);
  return (
    <span className="page-thumbnail">
      {/* eslint-disable-next-line @next/next/no-img-element -- a local file has no remote address to optimise. */}
      {isPdf(file) ? "PDF" : url && <img src={url} alt="" decoding="async" />}
    </span>
  );
}

type MenuPagesProps = {
  files: File[];
  onChange: (files: File[]) => void;
  /** Called when the menu is complete. */
  onDone: () => void;
  onBack: () => void;
  busy?: boolean;
  /** A German message about why the next step did not work. */
  error?: string;
};

/** Lets the owner add the missing pages of a menu and remove wrong ones. */
export function MenuPages({ files, onChange, onDone, onBack, busy = false, error }: MenuPagesProps) {
  return (
    <div className="screen">
      <StepHeader onBack={onBack} />
      <main className="screen-body">
        <h1 className="screen-title">Ist das die ganze Karte?</h1>
        <p>Füge alle Seiten hinzu. Daraus wird eine einzige Karte.</p>
        <ol className="card-list">
          {files.map((file, index) => (
            <li key={index}>
              <PageThumbnail file={file} />
              <span className="min-w-0 flex-1"><strong className="block">{isPdf(file) ? "PDF" : "Foto"} {index + 1}</strong><span className="muted block truncate">{file.name}</span></span>
              <button type="button" className="icon-button" aria-label={`${isPdf(file) ? "PDF" : "Foto"} ${index + 1} entfernen`} disabled={busy} onClick={() => onChange(files.filter((_, other) => other !== index))}><Icon name="trash" /></button>
            </li>
          ))}
        </ol>
      </main>
      <div className="screen-actions">
        {error && <p role="alert" className="form-message error">{error}</p>}
        {files.length < MAX_IMPORT_FILES
          ? <FileButton label="Weitere Seite hinzufügen" className="secondary-button" chosen={files.length} disabled={busy} onFiles={(added) => onChange([...files, ...added])} />
          : <p className="muted text-center">Mehr als {MAX_IMPORT_FILES} Dateien sind nicht möglich.</p>}
        <button type="button" className="primary-button" disabled={busy || !files.length} onClick={onDone}>{busy ? "Bitte warten…" : "Weiter"}</button>
      </div>
    </div>
  );
}

function PreviewedFile({ file, label }: { file: File; label: string }) {
  const url = useFileUrl(file);
  return isPdf(file)
    ? <a href={url || undefined} target="_blank" rel="noreferrer" className="secondary-button">{label} öffnen</a>
    // eslint-disable-next-line @next/next/no-img-element -- a local file has no remote address to optimise.
    : url && <img src={url} alt={label} decoding="async" />;
}

/** Shows the chosen menu, so that the owner can compare it with an imported price. */
function MenuFilePreview({ files, onClose }: { files: File[]; onClose: () => void }) {
  const numbered = files.map((file, index) => ({ file, label: files.length === 1 ? (isPdf(file) ? "PDF" : "Deine Karte") : `${isPdf(file) ? "PDF" : "Foto"} ${index + 1}` }));
  const photos = numbered.filter(({ file }) => !isPdf(file));
  return (
    <Sheet label="Deine Karte" onClose={onClose}>
      {photos.length > 0 && <div className="menu-photo">{photos.map((photo) => <PreviewedFile key={photo.label} {...photo} />)}</div>}
      {numbered.filter(({ file }) => isPdf(file)).map((pdf) => <PreviewedFile key={pdf.label} {...pdf} />)}
      <button type="button" className="primary-button" onClick={onClose}>Zurück zum Preis</button>
    </Sheet>
  );
}

type ImportReviewProps = {
  proposal: ImportProposal;
  /** The imported files. The owner can open them to look up a price. */
  files: File[];
  /** Step of the setup, shown in the header. */
  step?: number;
  /** Called when the owner goes back from the first screen. */
  onBack: () => void;
  /** Renders the buttons below the finished menu. */
  children: (categories: Category[]) => ReactNode;
};

/**
 * Lets the owner check an imported menu.
 *
 * Uncertain prices come first, one per screen. After that, the whole menu is shown, and a tap on a
 * drink opens its price again.
 */
export function ImportReview({ proposal, files, step, onBack, children }: ImportReviewProps) {
  const [queue] = useState(() => findUncertainVariantIds(proposal));
  const [position, setPosition] = useState(0);
  const [editing, setEditing] = useState<string | null>(null);
  const [prices, setPrices] = useState<Record<string, number | null>>({});
  const [input, setInput] = useState<string | null>(null);
  const [showFile, setShowFile] = useState(false);

  const all = new Map(proposal.categories.flatMap((category) => category.items.flatMap((item) => item.variants.map((variant) => [variant.id, { item, variant }] as const))));
  const current = all.get(editing ?? queue[position]);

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
              {files.length ? <button type="button" className="link-button" onClick={() => setShowFile(true)}><Icon name="image" />{files.length > 1 || isPdf(files[0]) ? "Karte ansehen" : "Foto ansehen"}</button> : <span />}
              <button type="button" className="link-button" onClick={() => settle(null)}>Weglassen</button>
            </div>
          </main>
          <div className="screen-actions">
            <button className="primary-button" disabled={!valid}>{!valid ? "Preis eintippen" : price === known ? <><Icon name="check" />{formatPrice(price)} stimmt</> : `${formatPrice(price)} speichern`}</button>
          </div>
        </form>
        {showFile && <MenuFilePreview files={files} onClose={() => setShowFile(false)} />}
      </>
    );
  }

  const categories = buildCategories(proposal, prices);
  const drinks = categories.flatMap((category) => category.drinks).length;
  // Warnings about a drink are left out here, because the owner has just checked its price.
  const notes = proposal.warnings.filter((warning) => !/^categories\.\d+\.items\.\d+/.test(warning.path));
  return (
    <>
      <StepHeader step={step} onBack={() => (queue.length ? setPosition(queue.length - 1) : onBack())} />
      <main className="screen-body">
        <h1 className="screen-title">{drinks === 1 ? "1 Getränk bereit" : `${drinks} Getränke bereit`}</h1>
        {notes.length > 0 && <ul className="import-notes">{notes.map((note, index) => <li key={index}>{note.message}</li>)}</ul>}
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
