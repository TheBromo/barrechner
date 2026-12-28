"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type CSSProperties } from "react";
import { discardDraftAction, publishBarAction } from "@/app/dashboard/actions";
import { formatPrice } from "@/lib/format";
import { DEFAULT_SIZE, hasActiveDrink, move, sameContent } from "@/lib/menu";
import { themeVariables } from "@/lib/theme";
import type { BarConfig, Category, Drink } from "@/lib/types";
import Calculator from "./Calculator";
import { CategorySheet, ConfirmSheet, DrinkSheet, LookSheet } from "./EditorSheets";
import MenuBoard, { BarLogo } from "./MenuBoard";
import { CONNECTION_ERROR, useDraft } from "./useDraft";
import { Icon } from "./ui";

type Open =
  | { kind: "look" }
  | { kind: "discard" }
  | { kind: "category"; category: Category | null }
  | { kind: "drink"; category: Category; drink: Drink | null; round: number };

/** Replaces the item with the same id or adds it, at the given place. */
function place<T extends { id: string }>(items: T[], item: T, position: number): T[] {
  const index = items.findIndex((other) => other.id === item.id);
  if (index < 0) return [...items, item];
  return move(items.map((other) => (other.id === item.id ? item : other)), index, position);
}

/** The calculator itself, with every drink, category and the header open for editing. */
export default function BarEditor({ barId, slug, initial, published }: { barId: string; slug: string; initial: BarConfig; published: BarConfig | null }) {
  const router = useRouter();
  const { config, change, replace, flush, error: saveError, saving } = useDraft(barId, initial);
  const [testing, setTesting] = useState(false);
  const [open, setOpen] = useState<Open | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const ready = hasActiveDrink(config);
  const changed = published !== null && !sameContent(config, published);
  const close = () => setOpen(null);
  const setCategories = (categories: Category[]) => { setNotice(""); setError(""); change({ ...config, categories }); };

  async function run(work: () => Promise<string | void>) {
    setBusy(true);
    setNotice("");
    try {
      setError(await work() ?? "");
    } catch {
      setError(CONNECTION_ERROR);
    } finally {
      setBusy(false);
    }
  }

  const publish = () => run(async () => {
    if (!await flush()) return;
    const result = await publishBarAction(barId);
    if (!result.ok) return result.error;
    if (published) setNotice("Die Änderungen sind live.");
    else router.push(`/dashboard/bars/${barId}/teilen`);
  });

  const discard = () => run(async () => {
    close();
    await flush();
    const result = await discardDraftAction(barId);
    if (!result.ok) return result.error;
    replace(published!);
  });

  /** The import page starts from the stored draft, so the last change has to be stored first. */
  const importMenu = () => run(async () => { if (await flush()) router.push(`/dashboard/bars/${barId}/karte`); });

  function saveDrink(category: Category, drink: Drink, position: number, another: boolean) {
    const next = { ...category, drinks: place(category.drinks, drink, position) };
    setCategories(config.categories.map((item) => (item.id === category.id ? next : item)));
    setOpen(another ? { kind: "drink", category: next, drink: null, round: Date.now() } : null);
  }

  const modes = (
    <div className="mode-switch" role="group" aria-label="Modus">
      <button type="button" aria-pressed={!testing} onClick={() => setTesting(false)}><Icon name="pencil" size={20} />Bearbeiten</button>
      <button type="button" aria-pressed={testing} disabled={!ready} onClick={() => setTesting(true)}><Icon name="play" size={20} />Testen</button>
    </div>
  );
  if (testing && ready) return <Calculator menu={config} slug={slug} preview toolbar={modes} />;

  return (
    <div className="calculator-theme calculator" style={themeVariables(config.theme.background, config.theme.accent) as CSSProperties}>
      <header className="calculator-header">
        <button type="button" className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 text-left" aria-label="Name und Aussehen ändern" onClick={() => setOpen({ kind: "look" })}>
          <BarLogo config={config} />
          <span className="min-w-0">
            <span className="flex items-center gap-2 text-xl leading-tight font-black tracking-tight"><span className="truncate">{config.displayName}</span><Icon name="pencil" size={18} /></span>
            <span className="theme-muted block text-sm" role="status">{saving ? "Wird gespeichert…" : !published ? "Entwurf" : changed ? "Live, mit neuen Änderungen" : "Live"}</span>
          </span>
        </button>
        <Link href="/dashboard/bars" className="icon-button" aria-label="Alle Bars und Konto"><Icon name="bars" /></Link>
      </header>
      {modes}

      <MenuBoard categories={config.categories} end={
        <div className="mt-6 grid gap-1">
          {config.categories.length < 30 && <button type="button" className="add-row" onClick={() => setOpen({ kind: "category", category: null })}><Icon name="plus" />Kategorie</button>}
          {ready && <button type="button" className="link-button mt-2" disabled={busy} onClick={() => void importMenu()}><Icon name="camera" />Neue Karte einlesen</button>}
        </div>
      }>
        {(category) => (
          <>
            <h2 className="category-title">
              <button type="button" className="flex min-h-11 min-w-0 items-center gap-2 text-left" aria-label={`Kategorie ${category.name} ändern`} onClick={() => setOpen({ kind: "category", category })}>{category.name}<Icon name="pencil" size={18} /></button>
            </h2>
            {category.drinks.map((drink) => (
              <button key={drink.id} type="button" className={`edit-row ${drink.active ? "" : "hidden-drink"}`} aria-label={`${drink.name} ändern`} onClick={() => setOpen({ kind: "drink", category, drink, round: 0 })}>
                <span className="min-w-0 flex-1">
                  <strong className="drink-name block">{drink.name}</strong>
                  {drink.note && <span className="drink-note block">{drink.note}</span>}
                  {!drink.active && <span className="drink-note block">Ausgeblendet</span>}
                  <span className="flex flex-wrap gap-x-4">
                    {drink.variants.map((variant) => <span key={variant.id}>{variant.label !== DEFAULT_SIZE && <span className="theme-muted">{variant.label} </span>}<span className="drink-price">{formatPrice(variant.price)}</span></span>)}
                  </span>
                </span>
                <Icon name="pencil" size={20} />
              </button>
            ))}
            {category.drinks.length < 100 && <button type="button" className="add-row" aria-label={`Getränk zu ${category.name} hinzufügen`} onClick={() => setOpen({ kind: "drink", category, drink: null, round: 0 })}><Icon name="plus" />Getränk</button>}
          </>
        )}
      </MenuBoard>

      <footer className="calculator-footer edit-actions">
        {(error || saveError) && <p role="alert" className="form-message error block min-h-0 text-base">{error || saveError}</p>}
        {notice && <p role="status" className="block min-h-0 py-1 text-center text-base">{notice}</p>}
        {saveError ? <button type="button" className="accent-button" disabled={saving} onClick={() => void flush()}>Nochmals speichern</button>
          : !ready ? <button type="button" className="accent-button" disabled={busy} onClick={() => void importMenu()}><Icon name="camera" />Karte fotografieren</button>
            : !published ? <button type="button" className="accent-button" disabled={busy} onClick={() => void publish()}>{busy ? "Bitte warten…" : "Bar veröffentlichen"}</button>
              : changed ? <>
                <button type="button" className="accent-button" disabled={busy} onClick={() => void publish()}>{busy ? "Bitte warten…" : "Änderungen veröffentlichen"}</button>
                <button type="button" className="link-button" disabled={busy} onClick={() => setOpen({ kind: "discard" })}>Verwerfen</button>
              </> : <Link href={`/dashboard/bars/${barId}/teilen`} className="accent-button"><Icon name="share" />Teilen</Link>}
      </footer>

      {open?.kind === "look" && <LookSheet config={config} barId={barId} slug={slug} published={published !== null} onClose={close} onRenamed={() => router.refresh()} onSave={(next) => { change(next); close(); }} />}
      {open?.kind === "category" && (
        <CategorySheet category={open.category} barId={barId} count={config.categories.length}
          index={open.category ? config.categories.findIndex((item) => item.id === open.category!.id) : config.categories.length}
          onClose={close}
          onSave={(category, position) => { setCategories(place(config.categories, category, position)); close(); }}
          onDelete={() => { setCategories(config.categories.filter((item) => item.id !== open.category!.id)); close(); }} />
      )}
      {open?.kind === "drink" && (
        <DrinkSheet key={open.round} drink={open.drink} categoryName={open.category.name} count={open.category.drinks.length}
          index={open.drink ? open.category.drinks.findIndex((item) => item.id === open.drink!.id) : open.category.drinks.length}
          onClose={close}
          onSave={(drink, position, another) => saveDrink(open.category, drink, position, another)}
          onDelete={() => { setCategories(config.categories.map((item) => (item.id === open.category.id ? { ...item, drinks: item.drinks.filter((drink) => drink.id !== open.drink!.id) } : item))); close(); }} />
      )}
      {open?.kind === "discard" && <ConfirmSheet title="Änderungen verwerfen?" confirm="Verwerfen" busy={busy} onConfirm={() => void discard()} onClose={close}>Der Rechner bleibt, wie er jetzt live ist.</ConfirmSheet>}
    </div>
  );
}
