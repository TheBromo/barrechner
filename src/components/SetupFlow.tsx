"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { enterAction } from "@/app/auth/actions";
import { nameBarAction, publishBarAction, saveDraftAction, startBarAction } from "@/app/dashboard/actions";
import { formatPrice } from "@/lib/format";
import { countDrinks } from "@/lib/menu";
import { emptyConfig } from "@/lib/seed";
import { normalizeSlug } from "@/lib/slug";
import { themeVariables } from "@/lib/theme";
import type { BarTheme, Category } from "@/lib/types";
import { configuredRootDomain } from "@/lib/urls";
import ColorPicker from "./ColorPicker";
import { FileButton, IMPORT_NOTE, MenuCheck, Reading, ReadingFailed, StepHeader } from "./ImportParts";
import { CONNECTION_ERROR } from "./useDraft";
import { useMenuImport } from "./useMenuImport";
import { useSlugCheck } from "./useSlugCheck";
import { Icon, Spinner } from "./ui";

type Step = "konto" | "name" | "karte" | "farben";


/** Steps are entries in the browser history, so the phone's back gesture goes one step back. */
function openStep(step: Step, replace = false) {
  window.history[replace ? "replaceState" : "pushState"](null, "", `?schritt=${step}`);
}
const goBack = () => window.history.back();

/**
 * From the menu photo to a live bar. The whole path is one page: the chosen file never leaves the
 * browser before the account exists, and a page change would lose it.
 */
export default function SetupFlow({ signedIn, landing = false }: { signedIn: boolean; landing?: boolean }) {
  const router = useRouter();
  const requested = useSearchParams().get("schritt") as Step | null;
  const [entered, setEntered] = useState(signedIn);
  const [byHand, setByHand] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [barId, setBarId] = useState("");
  const [named, setNamed] = useState({ name: "", slug: "" });
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [theme, setTheme] = useState<BarTheme>({ background: "#101a17", accent: "#f3ba45" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { state: reading, start, reset } = useMenuImport();

  const chosen = Boolean(file) || byHand;
  // After a reload the file is gone, so a step without its data falls back to the start.
  const step = requested === "konto" && chosen && !barId ? "konto"
    : requested === "name" && barId ? "name"
      : requested === "karte" && barId && file ? "karte"
        : requested === "farben" && barId && categories ? "farben" : null;

  useEffect(() => {
    if (!file) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [file]);
  useEffect(() => { window.scrollTo?.(0, 0); }, [step]);

  /** Runs a step that talks to the server, showing its error on the current screen. */
  async function attempt(work: () => Promise<string | void>) {
    setBusy(true);
    setError("");
    try {
      setError(await work() ?? "");
    } catch {
      setError(CONNECTION_ERROR);
    } finally {
      setBusy(false);
    }
  }

  async function openBar(menu: File | null, fromAccount: boolean): Promise<string | void> {
    let id = barId;
    if (!id) {
      const started = await startBarAction();
      if (!started.ok) return started.error;
      id = started.barId;
      setBarId(id);
    }
    if (menu) void start(id, menu);
    openStep("name", fromAccount);
  }

  function choose(menu: File | null) {
    setFile(menu);
    setByHand(!menu);
    setCategories(null);
    if (!menu) reset();
    if (entered) void attempt(() => openBar(menu, false));
    else { setError(""); openStep("konto"); }
  }

  function enter(mode: "signup" | "login", email: string, password: string) {
    void attempt(async () => {
      if (!entered) {
        const result = await enterAction(mode, email, password);
        if (!result.ok) return result.error;
        setEntered(true);
      }
      return openBar(file, true);
    });
  }

  function saveName(name: string, slug: string) {
    void attempt(async () => {
      const result = await nameBarAction(barId, name, slug);
      if (!result.ok) return result.error;
      setNamed({ name: name.trim(), slug });
      if (byHand) router.push(`/dashboard/bars/${barId}`);
      else openStep("karte");
    });
  }

  const config = (menu: Category[]) => ({ ...emptyConfig(named.name), theme, categories: menu });

  function saveMenu(menu: Category[]) {
    void attempt(async () => {
      const result = await saveDraftAction(barId, JSON.stringify(config(menu)));
      if (!result.ok) return result.error;
      setCategories(menu);
      openStep("farben");
    });
  }

  function publish() {
    void attempt(async () => {
      const saved = await saveDraftAction(barId, JSON.stringify(config(categories!)));
      if (!saved.ok) return saved.error;
      const published = await publishBarAction(barId);
      if (!published.ok) return published.error;
      router.replace(`/dashboard/bars/${barId}/teilen`);
    });
  }

  const message = error && <p role="alert" className="form-message error">{error}</p>;

  if (step === "konto") return <AccountStep file={file} busy={busy} error={error} entered={entered} onBack={goBack} onEnter={enter} />;

  if (step === "name") {
    return <NameStep saved={named} reading={reading} busy={busy} error={error} onBack={goBack} onSave={saveName} />;
  }

  if (step === "karte") {
    if (reading.status === "ready") {
      return (
        <div className="screen">
          <MenuCheck proposal={reading.proposal} file={file} step={3} onBack={goBack}>
            {(menu) => <>{message}<button type="button" className="primary-button" disabled={busy || menu.length === 0} onClick={() => saveMenu(menu)}>{busy ? "Bitte warten…" : "Alles übernehmen"}</button></>}
          </MenuCheck>
        </div>
      );
    }
    return (
      <div className="screen">
        <StepHeader step={2} onBack={goBack} />
        {reading.status === "failed"
          ? <ReadingFailed error={reading.error} onRetry={() => void start(barId, file!)} onFile={(next) => { setFile(next); void start(barId, next); }}><Link href={`/dashboard/bars/${barId}`} className="link-button">Von Hand eintragen</Link></ReadingFailed>
          : <Reading />}
      </div>
    );
  }

  if (step === "farben" && categories) {
    const samples = categories.flatMap((category) => category.drinks).slice(0, 2);
    return (
      <div className="screen">
        <StepHeader step={4} onBack={goBack} />
        <main className="screen-body">
          <h1 className="screen-title">Welche Farben passen?</h1>
          <div className="calculator-theme theme-sample" style={themeVariables(theme.background, theme.accent) as CSSProperties} aria-hidden="true">
            <strong className="py-4 text-lg">{named.name}</strong>
            {samples.map((drink) => <div key={drink.id} className="flex items-center gap-3 py-2"><span className="min-w-0 flex-1 truncate font-bold">{drink.name}</span><span className="drink-price">{formatPrice(drink.variants[0].price)}</span><span className="sample-plus"><Icon name="plus" size={20} /></span></div>)}
            <div className="sample-total"><span>Total</span><strong>CHF {formatPrice(samples.reduce((sum, drink) => sum + drink.variants[0].price, 0))}</strong></div>
          </div>
          <ColorPicker theme={theme} onChange={setTheme} />
        </main>
        <div className="screen-actions">
          {message}
          <button type="button" className="primary-button" disabled={busy} onClick={publish}>{busy ? "Wird veröffentlicht…" : "Bar veröffentlichen"}</button>
          <p className="muted text-center">Alle mit dem Link sehen dann deine Karte.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="screen">
      <header className="top-bar">
        {landing
          ? <><strong className="text-lg tracking-tight">barrechner.ch</strong><Link href={entered ? "/dashboard" : "/anmelden"} className="link-button no-underline">{entered ? "Meine Bars" : "Anmelden"}</Link></>
          : <Link href="/dashboard/bars" aria-label="Zurück" className="icon-button"><Icon name="back" /></Link>}
      </header>
      <main className="screen-body">
        {landing
          ? <><h1 className="screen-title text-[34px]">Aus deiner Getränkekarte wird ein Preisrechner</h1><p>Gratis. Läuft auf jedem Handy, auch ohne Netz.</p></>
          : <h1 className="screen-title">Fotografiere deine Getränkekarte</h1>}
        <MenuToCalculator />
      </main>
      <div className="screen-actions">
        {message}
        <FileButton label={busy ? "Bitte warten…" : "Foto oder PDF wählen"} disabled={busy} onFile={choose} />
        <p className="muted text-center">{IMPORT_NOTE}</p>
        <button type="button" className="link-button no-underline" disabled={busy} onClick={() => choose(null)}>Ohne Karte starten</button>
      </div>
    </div>
  );
}

function AccountStep({ file, busy, error, entered, onBack, onEnter }: { file: File | null; busy: boolean; error: string; entered: boolean; onBack: () => void; onEnter: (mode: "signup" | "login", email: string, password: string) => void }) {
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const login = mode === "login";
  return (
    <form className="screen" onSubmit={(event: FormEvent) => { event.preventDefault(); onEnter(mode, email, password); }}>
      <StepHeader step={1} onBack={onBack} />
      <main className="screen-body">
        <h1 className="screen-title">{login ? "Anmelden" : "Konto erstellen"}</h1>
        {file && <p className="file-chip"><Icon name="check" /><span className="min-w-0"><strong className="block truncate">{file.name}</strong><span className="muted">Wird gelesen, sobald du {login ? "angemeldet bist" : "ein Konto hast"}</span></span></p>}
        <label className="field-label">E-Mail<input type="email" name="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="field-input" /></label>
        <label className="field-label">Passwort<input type="password" name="password" minLength={login ? undefined : 8} autoComplete={login ? "current-password" : "new-password"} required placeholder={login ? undefined : "Mindestens 8 Zeichen"} value={password} onChange={(event) => setPassword(event.target.value)} className="field-input" /></label>
      </main>
      <div className="screen-actions">
        {error && <p role="alert" className="form-message error">{error}</p>}
        <button className="primary-button" disabled={busy}>{busy ? "Bitte warten…" : entered ? "Nochmals versuchen" : login ? "Anmelden" : "Weiter"}</button>
        {login && <a href="/passwort-vergessen" target="_blank" rel="noreferrer" className="link-button">Passwort vergessen?</a>}
        <button type="button" className="link-button" onClick={() => setMode(login ? "signup" : "login")}>{login ? "Neues Konto erstellen" : "Ich habe schon ein Konto"}</button>
      </div>
    </form>
  );
}

function NameStep({ saved, reading, busy, error, onBack, onSave }: { saved: { name: string; slug: string }; reading: ReturnType<typeof useMenuImport>["state"]; busy: boolean; error: string; onBack: () => void; onSave: (name: string, slug: string) => void }) {
  const [name, setName] = useState(saved.name);
  const [typedSlug, setTypedSlug] = useState<string | null>(saved.slug || null);
  const [editing, setEditing] = useState(false);
  const base = normalizeSlug(name);
  const derived = base.length >= 3 ? base : `${base || "meine"}-bar`;
  const wanted = typedSlug ?? derived;
  const check = useSlugCheck(wanted, saved.slug);
  // A taken address nobody typed on purpose is swapped for a free one without asking.
  const slug = typedSlug === null && check.status === "taken" && check.suggestion ? check.suggestion : wanted;
  const swapped = slug !== wanted;
  const problem = !swapped && (check.status === "taken" || check.status === "invalid");
  return (
    <form className="screen" onSubmit={(event) => { event.preventDefault(); onSave(name, normalizeSlug(slug)); }}>
      <StepHeader step={2} onBack={onBack} />
      <main className="screen-body">
        <label className="grid gap-5"><span className="screen-title" role="heading" aria-level={1}>Wie heisst deine Bar?</span>
          <input value={name} maxLength={80} required autoFocus autoComplete="off" onChange={(event) => { setName(event.target.value); if (!editing) setTypedSlug(null); }} className="field-input h-16 text-[22px] font-bold" />
        </label>
        {editing ? (
          <label className="field-label">Webadresse
            <span className="flex items-center gap-1.5"><input value={wanted} maxLength={32} autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(event) => setTypedSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} className="field-input min-w-0 flex-1" /><span className="font-normal">.{configuredRootDomain()}</span></span>
          </label>
        ) : name.trim() && (
          <div className="flex min-h-11 items-center gap-2">
            <span className="min-w-0 flex-1 break-words"><strong>{slug}</strong>.{configuredRootDomain()}</span>
            <button type="button" className="link-button" onClick={() => { setTypedSlug(slug); setEditing(true); }}>Ändern</button>
          </div>
        )}
        {name && <p role="status" className={`-mt-3 text-[15px] ${problem ? "text-[#a12828]" : "text-[#1f704c]"}`}>
          {problem ? check.message : check.status === "checking" ? "" : "Adresse ist frei"}
          {problem && check.suggestion && <button type="button" className="link-button" onClick={() => { setTypedSlug(check.suggestion); setEditing(true); }}>{check.suggestion} nehmen</button>}
        </p>}
      </main>
      <div className="screen-actions">
        {error && <p role="alert" className="form-message error">{error}</p>}
        {reading.status !== "idle" && (
          <div role="status" className="reading-card">
            {reading.status === "reading" && <><Spinner /><span><strong className="block">Deine Karte wird gelesen</strong><span className="muted">Das kann eine Minute dauern</span></span></>}
            {reading.status === "ready" && <><span className="text-[#1f704c]"><Icon name="check" size={28} /></span><strong>{countDrinks(reading.proposal.categories.map((category) => ({ drinks: category.items.map((item) => ({ ...item, active: true, variants: [] })) })))} Getränke gefunden</strong></>}
            {reading.status === "failed" && <><span className="text-[#76501c]"><Icon name="warning" size={28} /></span><strong>Die Karte wurde nicht gelesen</strong></>}
          </div>
        )}
        <button className="primary-button" disabled={busy || !name.trim() || problem}>{busy ? "Bitte warten…" : "Weiter"}</button>
      </div>
    </form>
  );
}

/** The paper menu that turns into a calculator: the whole idea of the app in one picture. */
function MenuToCalculator() {
  const paper = [["Bier 3 dl", "5.-"], ["Prosecco 1 dl", "7.-"], ["Aperol Spritz", "14.-"], ["Gin Tonic", "14.-"], ["Ice Tea 2 dl", "3.-"]];
  const rows = [["Bier", "5.00", "2"], ["Prosecco", "7.00", "1"], ["Aperol Spritz", "14.00", ""]];
  return (
    <div className="menu-art" aria-hidden="true">
      <div className="menu-art-paper"><strong>Getränke</strong>{paper.map(([name, price]) => <div key={name}><span>{name}</span><span>{price}</span></div>)}</div>
      <div className="menu-art-calculator">
        {rows.map(([name, price, quantity]) => <div key={name} className="menu-art-row"><span><strong>{name}</strong><em>{price}</em></span>{quantity && <b>{quantity}</b>}<i className={quantity ? "active" : ""}><Icon name="plus" size={18} /></i></div>)}
        <div className="menu-art-total"><span>Total</span><strong>17.00</strong></div>
      </div>
    </div>
  );
}
