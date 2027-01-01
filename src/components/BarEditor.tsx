"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type CSSProperties } from "react";
import { discardDraftAction, publishBarAction } from "@/app/dashboard/actions";
import { track } from "@/lib/analytics";
import { formatPrice } from "@/lib/format";
import { DEFAULT_SIZE, hasSameContent, moveItem } from "@/lib/menu";
import { themeVariables } from "@/lib/theme";
import type { BarConfig, Category, Drink } from "@/lib/types";
import BillOptionsSheet from "./BillOptionsSheet";
import Calculator from "./Calculator";
import { AppearanceSheet, CategorySheet, ConfirmSheet, DrinkSheet } from "./EditorSheets";
import MenuBoard, { BarLogo } from "./MenuBoard";
import PageColor from "./PageColor";
import TwintSheet from "./TwintSheet";
import WordingSheet from "./WordingSheet";
import { useAttempt } from "./useAttempt";
import { useDraft } from "./useDraft";
import { Icon, Sheet } from "./ui";

/** The sheet that is open above the menu. `null` stands for a new category or drink. */
type OpenSheet =
  | { kind: "appearance" }
  | { kind: "discard" }
  | { kind: "settings" }
  | { kind: "twint" }
  | { kind: "bill" }
  | { kind: "wording" }
  | { kind: "category"; category: Category | null }
  // A new `round` gives the owner an empty form when they add several drinks in a row.
  | { kind: "drink"; category: Category; drink: Drink | null; round: number };

/** Replaces the item with the same ID and moves it to `position`. An item that is not in the list is added at the end. */
function upsertAt<T extends { id: string }>(items: T[], item: T, position: number): T[] {
  const index = items.findIndex((other) => other.id === item.id);
  if (index < 0) return [...items, item];
  return moveItem(items.map((other) => (other.id === item.id ? item : other)), index, position);
}

type Props = {
  barId: string;
  slug: string;
  /** The stored draft. */
  initial: BarConfig;
  /** The version that is live, or `null` if the bar was never published. */
  published: BarConfig | null;
};

/**
 * Editor for the menu and the appearance of a bar.
 *
 * It looks like the calculator, and a tap on a drink, a category or the header edits it. Changes are
 * saved to the draft automatically and become visible to others when the owner publishes them. The
 * owner can also switch to the real calculator to try the draft.
 */
export default function BarEditor({ barId, slug, initial, published }: Props) {
  const router = useRouter();
  const { config, update, reset, flush, error: saveError, saving } = useDraft(barId, initial);
  const [testing, setTesting] = useState(false);
  const [open, setOpen] = useState<OpenSheet | null>(null);
  const { busy, error, attempt } = useAttempt();
  const [notice, setNotice] = useState("");

  const ready = config.categories.some((category) => category.drinks.some((drink) => drink.active));
  const changed = published !== null && !hasSameContent(config, published);
  const close = () => setOpen(null);
  const setCategories = (categories: Category[]) => { setNotice(""); update({ ...config, categories }); };

  const publish = () => attempt(async () => {
    if (!await flush()) return;
    const result = await publishBarAction(barId);
    if (!result.ok) return result.error;
    track("bar_published", { first: !published });
    if (published) setNotice("Die Änderungen sind live.");
    else router.push(`/dashboard/bars/${barId}/teilen`);
  });

  const discard = () => attempt(async () => {
    close();
    await flush();
    const result = await discardDraftAction(barId);
    if (!result.ok) return result.error;
    track("draft_discarded");
    reset(published!);
  });

  // The import page loads the draft from the server, so all changes must be saved first.
  const importMenu = () => attempt(async () => { if (await flush()) router.push(`/dashboard/bars/${barId}/karte`); });

  function saveDrink(category: Category, drink: Drink, position: number, another: boolean) {
    const next = { ...category, drinks: upsertAt(category.drinks, drink, position) };
    setCategories(config.categories.map((item) => (item.id === category.id ? next : item)));
    setOpen(another ? { kind: "drink", category: next, drink: null, round: Date.now() } : null);
  }

  function saveTwintCode(code: string) {
    track(code ? "twint_code_saved" : "twint_code_removed");
    setNotice("");
    // A new code is meant to be used, so it shows even if TWINT was hidden before.
    update({ ...config, twintCode: code || undefined, hiddenInBill: config.twintCode ? config.hiddenInBill : config.hiddenInBill?.filter((option) => option !== "twint") });
    close();
  }

  const modes = (
    <div className="mode-switch" role="group" aria-label="Modus">
      <button type="button" aria-pressed={!testing} onClick={() => setTesting(false)}><Icon name="pencil" size={20} />Bearbeiten</button>
      <button type="button" aria-pressed={testing} disabled={!ready} onClick={() => { track("calculator_tested"); setTesting(true); }}><Icon name="play" size={20} />Testen</button>
    </div>
  );
  if (testing && ready) return <Calculator menu={config} slug={slug} preview toolbar={modes} />;

  return (
    <div className="calculator-theme calculator" style={themeVariables(config.theme.background, config.theme.accent) as CSSProperties}>
      <PageColor color={config.theme.background} bottom="var(--bar-surface)" />
      <header className="calculator-header">
        <button type="button" className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 text-left" aria-label="Name und Aussehen ändern" onClick={() => setOpen({ kind: "appearance" })}>
          <BarLogo config={config} />
          <span className="min-w-0">
            <span className="flex items-center gap-2 text-xl leading-tight font-black tracking-tight"><span className="truncate">{config.displayName}</span><Icon name="pencil" size={18} /></span>
            <span className="theme-muted block text-sm" role="status">{saving ? "Wird gespeichert…" : !published ? "Entwurf" : changed ? "Live, mit neuen Änderungen" : "Live"}</span>
          </span>
        </button>
        {published && <Link href={`/dashboard/bars/${barId}/verkauf`} className="icon-button" aria-label="Verkäufe"><Icon name="chart" /></Link>}
        <Link href="/dashboard/bars" className="icon-button" aria-label="Alle Bars und Konto"><Icon name="bars" /></Link>
      </header>
      {modes}

      <MenuBoard categories={config.categories} footer={
        <div className="mt-6 grid gap-1">
          <button type="button" className="add-row" onClick={() => setOpen({ kind: "category", category: null })}><Icon name="plus" />Kategorie</button>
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
            <button type="button" className="add-row" aria-label={`Getränk zu ${category.name} hinzufügen`} onClick={() => setOpen({ kind: "drink", category, drink: null, round: 0 })}><Icon name="plus" />Getränk</button>
          </>
        )}
      </MenuBoard>

      <footer className="calculator-footer edit-actions">
        {(error || saveError) && <p role="alert" className="form-message error block min-h-0 text-base">{error || saveError}</p>}
        {notice && <p role="status" className="block min-h-0 py-1 text-center text-base">{notice}</p>}
        <div className="flex gap-2">
          {saveError ? <button type="button" className="accent-button" disabled={saving} onClick={() => void flush()}>Nochmals speichern</button>
            : !ready ? <button type="button" className="accent-button" disabled={busy} onClick={() => void importMenu()}><Icon name="camera" />Karte fotografieren</button>
              : !published || changed ? <button type="button" className="accent-button" disabled={busy} onClick={() => void publish()}>{busy ? "Bitte warten…" : published ? "Änderungen veröffentlichen" : "Bar veröffentlichen"}</button>
                : <Link href={`/dashboard/bars/${barId}/teilen`} className="accent-button"><Icon name="share" />Teilen</Link>}
          {ready && <button type="button" className="accent-button outlined settings-button" aria-label="Einstellungen" onClick={() => setOpen({ kind: "settings" })}><Icon name="settings" /></button>}
        </div>
        {ready && changed && !saveError && <button type="button" className="link-button" disabled={busy} onClick={() => setOpen({ kind: "discard" })}>Verwerfen</button>}
      </footer>

      {open?.kind === "appearance" && <AppearanceSheet config={config} barId={barId} slug={slug} published={published !== null} onClose={close} onRenamed={() => router.refresh()} onSave={(next) => { update(next); close(); }} />}
      {open?.kind === "category" && (
        <CategorySheet category={open.category} barId={barId} count={config.categories.length}
          index={open.category ? config.categories.findIndex((item) => item.id === open.category!.id) : config.categories.length}
          onClose={close}
          onSave={(category, position) => { setCategories(upsertAt(config.categories, category, position)); close(); }}
          onDelete={() => { setCategories(config.categories.filter((item) => item.id !== open.category!.id)); close(); }} />
      )}
      {open?.kind === "drink" && (
        <DrinkSheet key={open.round} drink={open.drink} categoryName={open.category.name} count={open.category.drinks.length}
          index={open.drink ? open.category.drinks.findIndex((item) => item.id === open.drink!.id) : open.category.drinks.length}
          onClose={close}
          onSave={(drink, position, another) => saveDrink(open.category, drink, position, another)}
          onDelete={() => { setCategories(config.categories.map((item) => (item.id === open.category.id ? { ...item, drinks: item.drinks.filter((drink) => drink.id !== open.drink!.id) } : item))); close(); }} />
      )}
      {open?.kind === "settings" && (
        <Sheet label="Einstellungen" onClose={close}>
          <h2 className="sheet-title">Einstellungen</h2>
          <div className="card-list">
            <button type="button" onClick={() => setOpen({ kind: "twint" })}><Icon name="qr" /><strong className="flex-1">{config.twintCode ? "TWINT-Code ändern" : "TWINT-Code hinzufügen"}</strong><Icon name="forward" /></button>
            <button type="button" onClick={() => setOpen({ kind: "bill" })}><Icon name="card" /><strong className="flex-1">Rechnung anpassen</strong><Icon name="forward" /></button>
            <button type="button" onClick={() => setOpen({ kind: "wording" })}><Icon name="language" /><strong className="flex-1">Sprache des Rechners</strong><Icon name="forward" /></button>
          </div>
          <button type="button" className="secondary-button" onClick={close}>Schliessen</button>
        </Sheet>
      )}
      {open?.kind === "twint" && <TwintSheet code={config.twintCode ?? ""} onSave={saveTwintCode} onClose={() => setOpen({ kind: "settings" })} />}
      {open?.kind === "bill" && <BillOptionsSheet config={config} onSave={(hidden) => { setNotice(""); update({ ...config, hiddenInBill: hidden.length ? hidden : undefined }); close(); }} onClose={() => setOpen({ kind: "settings" })} />}
      {open?.kind === "wording" && <WordingSheet config={config} onSave={(wording) => { setNotice(""); update({ ...config, wording }); close(); }} onClose={() => setOpen({ kind: "settings" })} />}
      {open?.kind === "discard" && <ConfirmSheet title="Änderungen verwerfen?" confirmLabel="Verwerfen" busy={busy} onConfirm={() => void discard()} onClose={close}>Der Rechner bleibt, wie er jetzt live ist.</ConfirmSheet>}
    </div>
  );
}
