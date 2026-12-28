"use client";

import { useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { renameBarAction } from "@/app/dashboard/actions";
import { formatPrice, parsePrice } from "@/lib/format";
import { DEFAULT_SIZE, newId } from "@/lib/menu";
import { normalizeSlug } from "@/lib/slug";
import { themeVariables } from "@/lib/theme";
import type { BarConfig, Category, Drink } from "@/lib/types";
import { configuredRootDomain } from "@/lib/urls";
import ColorPicker from "./ColorPicker";
import IconEditor from "./IconEditor";
import { BarLogo } from "./MenuBoard";
import { CONNECTION_ERROR } from "./useDraft";
import { useSlugCheck } from "./useSlugCheck";
import { Icon, Sheet } from "./ui";

/** A form on its own page, with its save button at the bottom. */
function FormPage({ label, onClose, onSubmit, onDelete, deleteLabel, actions, children }: { label: string; onClose: () => void; onSubmit: () => void; onDelete?: () => void; deleteLabel?: string; actions: ReactNode; children: ReactNode }) {
  return (
    <Sheet label={label} onClose={onClose} look="page">
      <form className="screen" onSubmit={(event: FormEvent) => { event.preventDefault(); onSubmit(); }}>
        <div className="step-header">
          <button type="button" className="icon-button" aria-label="Zurück" onClick={onClose}><Icon name="back" /></button>
          <h2 className="min-w-0 flex-1 truncate text-center font-bold">{label}</h2>
          {onDelete ? <button type="button" className="icon-button danger-text" aria-label={deleteLabel} onClick={onDelete}><Icon name="trash" /></button> : <span className="w-11" />}
        </div>
        <div className="screen-body">{children}</div>
        <div className="screen-actions">{actions}</div>
      </form>
    </Sheet>
  );
}

function Position({ index, count, onMove }: { index: number; count: number; onMove: (to: number) => void }) {
  return (
    <div>
      <span className="flex-1">Platz <strong>{index + 1}</strong> von {count}</span>
      <button type="button" className="icon-button outlined" aria-label="Nach oben" disabled={index === 0} onClick={() => onMove(index - 1)}><Icon name="up" /></button>
      <button type="button" className="icon-button outlined" aria-label="Nach unten" disabled={index === count - 1} onClick={() => onMove(index + 1)}><Icon name="down" /></button>
    </div>
  );
}

export function ConfirmSheet({ title, children, confirm, busy = false, onConfirm, onClose, extra }: { title: string; children?: ReactNode; confirm: string; busy?: boolean; onConfirm: () => void; onClose: () => void; extra?: ReactNode }) {
  return (
    <Sheet label={title} onClose={onClose}>
      <h2 className="sheet-title">{title}</h2>
      {children && <p>{children}</p>}
      <button type="button" className="primary-button danger" disabled={busy} onClick={onConfirm}>{confirm}</button>
      {extra}
      <button type="button" className="link-button" onClick={onClose}>Abbrechen</button>
    </Sheet>
  );
}

type DraftVariant = { id: string; label: string; price: string };
const emptyVariant = (): DraftVariant => ({ id: newId("variant"), label: "", price: "" });

/** `drink` is null for a new one. `onSave` gets the place the drink should have in its category. */
export function DrinkSheet({ drink, categoryName, index, count, onSave, onDelete, onClose }: {
  drink: Drink | null;
  categoryName: string;
  index: number;
  count: number;
  onSave: (drink: Drink, position: number, another: boolean) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(drink?.name ?? "");
  const [note, setNote] = useState(drink?.note ?? "");
  const [active, setActive] = useState(drink?.active ?? true);
  const [variants, setVariants] = useState<DraftVariant[]>(() => drink?.variants.map((variant) => ({ id: variant.id, label: variant.label === DEFAULT_SIZE ? "" : variant.label, price: formatPrice(variant.price) })) ?? [emptyVariant()]);
  const [position, setPosition] = useState(index);
  const [deleting, setDeleting] = useState(false);

  const missing = !name.trim() ? "Namen eintippen"
    : variants.some((variant) => Number.isNaN(parsePrice(variant.price))) ? "Preis eintippen"
      : variants.length > 1 && variants.some((variant) => !variant.label.trim()) ? "Grösse eintippen" : "";

  const result = (shown = active): Drink => ({
    id: drink?.id ?? newId("drink"),
    name: name.trim(),
    ...(note.trim() ? { note: note.trim() } : {}),
    active: shown,
    variants: variants.map((variant) => ({ id: variant.id, label: variant.label.trim() || DEFAULT_SIZE, price: parsePrice(variant.price) })),
  });
  const setVariant = (id: string, change: Partial<DraftVariant>) => setVariants((all) => all.map((variant) => (variant.id === id ? { ...variant, ...change } : variant)));

  return (
    <FormPage label={drink ? "Getränk" : `Neu in ${categoryName}`} onClose={onClose} onSubmit={() => { if (!missing) onSave(result(), position, false); }}
      onDelete={drink ? () => setDeleting(true) : undefined} deleteLabel="Getränk löschen"
      actions={<>
        <button className="primary-button" disabled={Boolean(missing)}>{missing || "Speichern"}</button>
        {!drink && <button type="button" className="secondary-button" disabled={Boolean(missing)} onClick={() => onSave(result(), position, true)}>Speichern und nächstes eintragen</button>}
      </>}>
      <label className="field-label">Name<input value={name} maxLength={100} autoFocus={!drink} autoComplete="off" onChange={(event) => setName(event.target.value)} className="field-input h-15 text-[22px] font-bold" /></label>
      <div className="grid gap-2">
        <div className="flex gap-2 text-[15px] font-bold" aria-hidden="true"><span className="flex-1">Grösse</span><span className="flex-1">CHF</span>{variants.length > 1 && <span className="w-11" />}</div>
        {variants.map((variant) => (
          <div key={variant.id} className="flex items-center gap-2">
            <input aria-label="Grösse" placeholder="z. B. 3 dl" maxLength={40} autoComplete="off" value={variant.label} onChange={(event) => setVariant(variant.id, { label: event.target.value })} className="field-input min-w-0 flex-1" />
            <input aria-label="Preis in Franken" inputMode="decimal" placeholder="0.00" autoComplete="off" value={variant.price} onChange={(event) => setVariant(variant.id, { price: event.target.value })} aria-invalid={(variant.price !== "" && Number.isNaN(parsePrice(variant.price))) || undefined} className="field-input min-w-0 flex-1 font-bold" />
            {variants.length > 1 && <button type="button" className="icon-button" aria-label={`Grösse ${variant.label} entfernen`} onClick={() => setVariants((all) => all.filter((item) => item.id !== variant.id))}><Icon name="close" /></button>}
          </div>
        ))}
        {variants.length < 20 && <button type="button" className="link-button justify-self-start px-0" onClick={() => setVariants((all) => [...all, emptyVariant()])}><Icon name="plus" />Weitere Grösse</button>}
      </div>
      <label className="field-label">Beschreibung (freiwillig)<input value={note} maxLength={200} autoComplete="off" onChange={(event) => setNote(event.target.value)} className="field-input" /></label>
      {drink && (
        <div className="card-list">
          <button type="button" role="switch" aria-checked={active} onClick={() => setActive(!active)}><strong className="flex-1">Im Rechner zeigen</strong><span className="switch" aria-hidden="true"><span /></span></button>
          {count > 1 && <Position index={position} count={count} onMove={setPosition} />}
        </div>
      )}
      {deleting && (
        <ConfirmSheet title={`${drink?.name} löschen?`} confirm="Löschen" onConfirm={onDelete} onClose={() => setDeleting(false)}
          extra={drink?.active && !missing && <button type="button" className="secondary-button" onClick={() => onSave(result(false), position, false)}>Nur ausblenden</button>} />
      )}
    </FormPage>
  );
}

export function CategorySheet({ category, barId, index, count, onSave, onDelete, onClose }: {
  category: Category | null;
  barId: string;
  index: number;
  count: number;
  onSave: (category: Category, position: number) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(category?.name ?? "");
  const [icon, setIcon] = useState({ image: category?.image ?? "", emoji: category?.emoji ?? "" });
  const [position, setPosition] = useState(index);
  const [deleting, setDeleting] = useState(false);
  const drinks = category?.drinks.length ?? 0;
  return (
    <FormPage label={category ? "Kategorie" : "Neue Kategorie"} onClose={onClose} onDelete={category && count > 1 ? () => setDeleting(true) : undefined} deleteLabel="Kategorie löschen"
      onSubmit={() => { if (name.trim()) onSave({ id: category?.id ?? newId("cat"), drinks: category?.drinks ?? [], name: name.trim(), ...icon }, position); }}
      actions={<button className="primary-button" disabled={!name.trim()}>{name.trim() ? "Speichern" : "Namen eintippen"}</button>}>
      <label className="field-label">Name<input value={name} maxLength={80} autoFocus={!category} autoComplete="off" onChange={(event) => setName(event.target.value)} className="field-input h-15 text-[22px] font-bold" /></label>
      <IconEditor label="Symbol" kind="category" barId={barId} value={icon} onChange={setIcon} />
      {category && count > 1 && <div className="card-list"><Position index={position} count={count} onMove={setPosition} /></div>}
      {deleting && (
        <ConfirmSheet title={`${category?.name} löschen?`} confirm="Löschen" onConfirm={onDelete} onClose={() => setDeleting(false)}>
          {drinks > 0 && (drinks === 1 ? "Das Getränk darin wird auch gelöscht." : `Die ${drinks} Getränke darin werden auch gelöscht.`)}
        </ConfirmSheet>
      )}
    </FormPage>
  );
}

export function LookSheet({ config, barId, slug, published, onSave, onRenamed, onClose }: { config: BarConfig; barId: string; slug: string; published: boolean; onSave: (config: BarConfig) => void; onRenamed: () => void; onClose: () => void }) {
  const [name, setName] = useState(config.displayName);
  const [icon, setIcon] = useState({ image: config.logoUrl, emoji: config.logoEmoji });
  const [theme, setTheme] = useState(config.theme);
  const [renaming, setRenaming] = useState(false);
  const next: BarConfig = { ...config, displayName: name.trim(), logoUrl: icon.image, logoEmoji: icon.emoji, theme };
  return (
    <FormPage label="Name und Aussehen" onClose={onClose} onSubmit={() => { if (name.trim()) onSave(next); }}
      actions={<button className="primary-button" disabled={!name.trim()}>{name.trim() ? "Speichern" : "Namen eintippen"}</button>}>
      <div className="calculator-theme flex items-center gap-3 rounded-[18px] px-4 py-3" style={themeVariables(theme.background, theme.accent) as CSSProperties} aria-hidden="true">
        <BarLogo config={next} /><strong className="min-w-0 flex-1 truncate text-lg">{name}</strong><span className="calculator-logo w-auto px-3 text-base">CHF 5.00</span>
      </div>
      <label className="field-label">Name<input value={name} maxLength={80} autoComplete="off" onChange={(event) => setName(event.target.value)} className="field-input" /></label>
      <IconEditor label="Logo" kind="logo" barId={barId} value={icon} onChange={setIcon} />
      <div className="grid gap-2"><span className="text-[15px] font-bold">Farben</span><ColorPicker theme={theme} onChange={setTheme} /></div>
      <div className="card-list">
        <button type="button" onClick={() => setRenaming(true)}><span className="min-w-0 flex-1"><strong className="block">Webadresse</strong><span className="muted block break-words">{slug}.{configuredRootDomain()}</span></span><Icon name="pencil" /></button>
      </div>
      {renaming && <AddressSheet barId={barId} slug={slug} published={published} onRenamed={() => { setRenaming(false); onRenamed(); }} onClose={() => setRenaming(false)} />}
    </FormPage>
  );
}

function AddressSheet({ barId, slug, published, onRenamed, onClose }: { barId: string; slug: string; published: boolean; onRenamed: () => void; onClose: () => void }) {
  const [value, setValue] = useState(slug);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const check = useSlugCheck(value, slug);
  const blocked = check.status === "taken" || check.status === "invalid";

  async function save() {
    setBusy(true);
    const result = await renameBarAction(barId, normalizeSlug(value)).catch(() => ({ ok: false as const, error: CONNECTION_ERROR }));
    setBusy(false);
    if (result.ok) onRenamed();
    else setError(result.error);
  }

  return (
    <Sheet label="Webadresse ändern" onClose={onClose}>
      <h2 className="sheet-title">Webadresse ändern</h2>
      <label className="field-label"><span className="sr-only">Webadresse</span>
        <span className="flex items-center gap-1.5"><input value={value} maxLength={32} autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(event) => { setError(""); setValue(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-")); }} className="field-input min-w-0 flex-1" /><span className="font-normal">.{configuredRootDomain()}</span></span>
      </label>
      {(error || blocked) && <p role="alert" className="danger-text">{error || check.message}</p>}
      {published && <p className="muted">Die alte Adresse leitet noch 30 Tage weiter.</p>}
      <button type="button" className="primary-button" disabled={busy || blocked || value === slug} onClick={() => void save()}>{busy ? "Bitte warten…" : "Adresse ändern"}</button>
    </Sheet>
  );
}
