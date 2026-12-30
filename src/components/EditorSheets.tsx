"use client";

import { useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { renameBarAction } from "@/app/dashboard/actions";
import { formatPrice, parsePrice } from "@/lib/format";
import { DEFAULT_SIZE, createId } from "@/lib/menu";
import { themeVariables } from "@/lib/theme";
import type { BarConfig, Category, Drink } from "@/lib/types";
import { configuredRootDomain } from "@/lib/urls";
import ColorPicker from "./ColorPicker";
import IconEditor from "./IconEditor";
import { BarLogo } from "./MenuBoard";
import { useAttempt } from "./useAttempt";
import { useSlugCheck } from "./useSlugCheck";
import { Icon, Sheet } from "./ui";

type FormPageProps = {
  label: string;
  onClose: () => void;
  onSubmit: () => void;
  /** Shows a delete button in the header if it is set. */
  onDelete?: () => void;
  deleteLabel?: string;
  /** Buttons at the bottom of the page. */
  actions: ReactNode;
  children: ReactNode;
};

/** A form that fills the screen, with a header and buttons at the bottom. */
export function FormPage({ label, onClose, onSubmit, onDelete, deleteLabel, actions, children }: FormPageProps) {
  return (
    <Sheet label={label} onClose={onClose} variant="page">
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

/** Moves an item up or down in its list. `index` starts at 0. */
function Position({ index, count, onMove }: { index: number; count: number; onMove: (to: number) => void }) {
  return (
    <div>
      <span className="flex-1">Platz <strong>{index + 1}</strong> von {count}</span>
      <button type="button" className="icon-button outlined" aria-label="Nach oben" disabled={index === 0} onClick={() => onMove(index - 1)}><Icon name="up" /></button>
      <button type="button" className="icon-button outlined" aria-label="Nach unten" disabled={index === count - 1} onClick={() => onMove(index + 1)}><Icon name="down" /></button>
    </div>
  );
}

type ConfirmSheetProps = {
  /** The question to the owner. */
  title: string;
  /** Explains what will happen. */
  children?: ReactNode;
  confirmLabel: string;
  /** Disables the confirm button while the action is running. */
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
  /** Another button between confirm and cancel, for example a milder alternative. */
  secondaryAction?: ReactNode;
};

/** Asks for confirmation before something is deleted, archived or discarded. */
export function ConfirmSheet({ title, children, confirmLabel, busy = false, onConfirm, onClose, secondaryAction }: ConfirmSheetProps) {
  return (
    <Sheet label={title} onClose={onClose}>
      <h2 className="sheet-title">{title}</h2>
      {children && <p>{children}</p>}
      <button type="button" className="primary-button danger" disabled={busy} onClick={onConfirm}>{confirmLabel}</button>
      {secondaryAction}
      <button type="button" className="link-button" onClick={onClose}>Abbrechen</button>
    </Sheet>
  );
}

/** A variant while it is being edited. The price is still the text that the owner typed. */
type DraftVariant = { id: string; label: string; price: string };
const emptyVariant = (): DraftVariant => ({ id: createId("variant"), label: "", price: "" });

type DrinkSheetProps = {
  /** The drink to edit, or `null` to add a new one. */
  drink: Drink | null;
  categoryName: string;
  /** Position of the drink in its category, starting at 0. */
  index: number;
  /** Number of drinks in the category. */
  count: number;
  /** Receives the drink and its new position. `another` is `true` if the owner wants to add one more drink. */
  onSave: (drink: Drink, position: number, another: boolean) => void;
  onDelete: () => void;
  onClose: () => void;
};

/** Form for adding or editing a drink with its sizes and prices. */
export function DrinkSheet({ drink, categoryName, index, count, onSave, onDelete, onClose }: DrinkSheetProps) {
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
    id: drink?.id ?? createId("drink"),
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
        <button type="button" className="link-button justify-self-start px-0" onClick={() => setVariants((all) => [...all, emptyVariant()])}><Icon name="plus" />Weitere Grösse</button>
      </div>
      <label className="field-label">Beschreibung (freiwillig)<input value={note} maxLength={200} autoComplete="off" onChange={(event) => setNote(event.target.value)} className="field-input" /></label>
      {drink && (
        <div className="card-list">
          <button type="button" role="switch" aria-checked={active} onClick={() => setActive(!active)}><strong className="flex-1">Im Rechner zeigen</strong><span className="switch" aria-hidden="true"><span /></span></button>
          {count > 1 && <Position index={position} count={count} onMove={setPosition} />}
        </div>
      )}
      {deleting && (
        <ConfirmSheet title={`${drink?.name} löschen?`} confirmLabel="Löschen" onConfirm={onDelete} onClose={() => setDeleting(false)}
          secondaryAction={drink?.active && !missing && <button type="button" className="secondary-button" onClick={() => onSave(result(false), position, false)}>Nur ausblenden</button>} />
      )}
    </FormPage>
  );
}

type CategorySheetProps = {
  /** The category to edit, or `null` to add a new one. */
  category: Category | null;
  barId: string;
  /** Position of the category in the menu, starting at 0. */
  index: number;
  /** Number of categories in the menu. The last one cannot be deleted. */
  count: number;
  /** Receives the category and its new position. */
  onSave: (category: Category, position: number) => void;
  onDelete: () => void;
  onClose: () => void;
};

/** Form for adding or editing a category with its name and icon. */
export function CategorySheet({ category, barId, index, count, onSave, onDelete, onClose }: CategorySheetProps) {
  const [name, setName] = useState(category?.name ?? "");
  const [icon, setIcon] = useState({ image: category?.image ?? "", emoji: category?.emoji ?? "" });
  const [position, setPosition] = useState(index);
  const [deleting, setDeleting] = useState(false);
  const drinks = category?.drinks.length ?? 0;
  return (
    <FormPage label={category ? "Kategorie" : "Neue Kategorie"} onClose={onClose} onDelete={category && count > 1 ? () => setDeleting(true) : undefined} deleteLabel="Kategorie löschen"
      onSubmit={() => { if (name.trim()) onSave({ id: category?.id ?? createId("cat"), drinks: category?.drinks ?? [], name: name.trim(), ...icon }, position); }}
      actions={<button className="primary-button" disabled={!name.trim()}>{name.trim() ? "Speichern" : "Namen eintippen"}</button>}>
      <label className="field-label">Name<input value={name} maxLength={80} autoFocus={!category} autoComplete="off" onChange={(event) => setName(event.target.value)} className="field-input h-15 text-[22px] font-bold" /></label>
      <IconEditor label="Symbol" kind="category" barId={barId} value={icon} onChange={setIcon} />
      {category && count > 1 && <div className="card-list"><Position index={position} count={count} onMove={setPosition} /></div>}
      {deleting && (
        <ConfirmSheet title={`${category?.name} löschen?`} confirmLabel="Löschen" onConfirm={onDelete} onClose={() => setDeleting(false)}>
          {drinks > 0 && (drinks === 1 ? "Das Getränk darin wird auch gelöscht." : `Die ${drinks} Getränke darin werden auch gelöscht.`)}
        </ConfirmSheet>
      )}
    </FormPage>
  );
}

type AppearanceSheetProps = {
  config: BarConfig;
  barId: string;
  slug: string;
  /** Whether the bar is live, so that its old address will redirect after a change. */
  published: boolean;
  onSave: (config: BarConfig) => void;
  /** Called after the address was changed. The address is saved separately from the other fields. */
  onRenamed: () => void;
  onClose: () => void;
};

/** Form for the name, logo, colours and address of a bar. */
export function AppearanceSheet({ config, barId, slug, published, onSave, onRenamed, onClose }: AppearanceSheetProps) {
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

type AddressSheetProps = Pick<AppearanceSheetProps, "barId" | "slug" | "published" | "onRenamed" | "onClose">;

/** Changes the address of a bar and checks whether the new one is free. */
function AddressSheet({ barId, slug, published, onRenamed, onClose }: AddressSheetProps) {
  const [value, setValue] = useState(slug);
  const { busy, error, attempt } = useAttempt();
  const check = useSlugCheck(value, slug);
  const blocked = check.status === "taken";

  const save = () => attempt(async () => {
    const result = await renameBarAction(barId, value);
    if (!result.ok) return result.error;
    onRenamed();
  });

  return (
    <Sheet label="Webadresse ändern" onClose={onClose}>
      <h2 className="sheet-title">Webadresse ändern</h2>
      <label className="field-label"><span className="sr-only">Webadresse</span>
        <span className="flex items-center gap-1.5"><input value={value} maxLength={32} autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(event) => setValue(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} className="field-input min-w-0 flex-1" /><span className="font-normal">.{configuredRootDomain()}</span></span>
      </label>
      {(error || blocked) && <p role="alert" className="danger-text">{error || check.message}</p>}
      {published && <p className="muted">Die alte Adresse leitet noch 30 Tage weiter.</p>}
      <button type="button" className="primary-button" disabled={busy || blocked || value === slug} onClick={() => void save()}>{busy ? "Bitte warten…" : "Adresse ändern"}</button>
    </Sheet>
  );
}
