"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { authenticateAction } from "@/app/auth/actions";
import { nameBarAction, publishBarAction, saveDraftAction, startBarAction } from "@/app/dashboard/actions";
import { track } from "@/lib/analytics";
import { formatPrice } from "@/lib/format";
import { emptyConfig } from "@/lib/seed";
import { normalizeSlug } from "@/lib/slug";
import { themeVariables } from "@/lib/theme";
import type { BarTheme, Category } from "@/lib/types";
import { configuredRootDomain } from "@/lib/urls";
import ColorPicker from "./ColorPicker";
import LegalLinks from "./LegalLinks";
import { FileButton, IMPORT_NOTE, ImportFailed, ImportProgress, ImportReview, MenuPages, StepHeader, mayMissPages } from "./ImportParts";
import { useAttempt } from "./useAttempt";
import { useMenuImport, type ImportState } from "./useMenuImport";
import { useSlugCheck } from "./useSlugCheck";
import { useUnloadWarning } from "./useUnloadWarning";
import { Icon, Spinner } from "./ui";

/** Steps of the setup as they appear in the address, for example `?schritt=name`. */
type SetupStep = "seiten" | "konto" | "name" | "karte" | "farben";

/**
 * Opens a step of the setup.
 *
 * Each step is an entry in the browser history, so the back button returns to the previous step.
 *
 * @param replace - Replaces the current entry, so that the back button skips it.
 */
function openStep(step: SetupStep, replace = false) {
  window.history[replace ? "replaceState" : "pushState"](null, "", `?schritt=${step}`);
}

const goBack = () => window.history.back();

type Props = {
  signedIn: boolean;
  /** Shows the introduction for new visitors. Used on the start page. */
  landing?: boolean;
};

/**
 * Guides the owner from a photo of the menu to a published bar.
 *
 * The steps are pages of the menu, account, name, menu check and colours. The menu is read in the background while the
 * owner names the bar. Owners can also start without a menu and add the drinks in the editor.
 *
 * All steps share one page. The chosen files stay in the browser until the account exists, and opening
 * another page would lose them.
 */
export default function SetupFlow({ signedIn, landing = false }: Props) {
  const router = useRouter();
  const requested = useSearchParams().get("schritt") as SetupStep | null;
  const [authenticated, setAuthenticated] = useState(signedIn);
  const [files, setFiles] = useState<File[]>([]);
  /** The files that were last sent to be read. */
  const [sent, setSent] = useState<File[]>([]);
  const [barId, setBarId] = useState("");
  const [named, setNamed] = useState({ name: "", slug: "" });
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [theme, setTheme] = useState<BarTheme>({ background: "#101a17", accent: "#f3ba45" });
  const { busy, error, attempt } = useAttempt();
  const { state: reading, start, reset } = useMenuImport();

  // The data is lost on a reload. A step that needs missing data shows the start instead.
  const step = requested === "seiten" && files.length ? "seiten"
    : requested === "konto" && !barId ? "konto"
    : requested === "name" && barId ? "name"
      : requested === "karte" && barId && files.length ? "karte"
        : requested === "farben" && barId && categories ? "farben" : null;

  useUnloadWarning(files.length > 0);
  useEffect(() => { window.scrollTo(0, 0); }, [step]);

  /** Creates the bar if necessary, starts reading the menu and opens the next step. */
  async function openBar(menu: File[], fromAccount: boolean): Promise<string | void> {
    let id = barId;
    if (!id) {
      const started = await startBarAction();
      if (!started.ok) return started.error;
      id = started.barId;
      setBarId(id);
    }
    // An owner who only went back and forth keeps the result.
    if (menu.length && (menu !== sent || reading.status === "failed" || reading.status === "idle")) read(id, menu);
    // An owner who chose other files after a failed attempt has already named the bar.
    const next = menu.length && named.name ? "karte" : "name";
    openStep(next, fromAccount || step === next);
  }

  function read(id: string, menu: File[]) {
    setSent(menu);
    void start(id, menu);
  }

  /** Takes the files from the file chooser. An empty list starts without a menu. */
  function choose(menu: File[]) {
    if (menu.length) track("menu_chosen", { file_type: menu[0].type });
    else track("setup_without_menu");
    setFiles(menu);
    if (!menu.length) reset();
    if (menu.length && mayMissPages(menu)) openStep("seiten");
    else submit(menu);
  }

  function submit(menu: File[]) {
    if (authenticated) void attempt(() => openBar(menu, false));
    else openStep("konto");
  }

  function authenticate(mode: "signup" | "login", email: string, password: string) {
    void attempt(async () => {
      if (!authenticated) {
        const result = await authenticateAction(mode, email, password);
        if (!result.ok) return result.error;
        track(mode === "signup" ? "signed_up" : "signed_in");
        setAuthenticated(true);
      }
      return openBar(files, true);
    });
  }

  function saveName(name: string, slug: string) {
    void attempt(async () => {
      const result = await nameBarAction(barId, name, slug);
      if (!result.ok) return result.error;
      track("bar_named");
      setNamed({ name, slug });
      if (!files.length) router.push(`/dashboard/bars/${barId}`);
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
      track("bar_published", { first: true });
      router.replace(`/dashboard/bars/${barId}/teilen`);
    });
  }

  const message = error && <p role="alert" className="form-message error">{error}</p>;

  if (step === "seiten") return <MenuPages files={files} busy={busy} error={error} onChange={(next) => { setFiles(next); if (!next.length) goBack(); }} onDone={() => submit(files)} onBack={goBack} />;

  if (step === "konto") return <AccountStep files={files} busy={busy} error={error} authenticated={authenticated} onBack={goBack} onSubmit={authenticate} />;

  if (step === "name") {
    return <NameStep saved={named} reading={reading} busy={busy} error={error} onBack={goBack} onSave={saveName} />;
  }

  if (step === "karte") {
    if (reading.status === "ready") {
      return (
        <div className="screen">
          <ImportReview proposal={reading.proposal} files={files} step={3} onBack={goBack}>
            {(menu) => <>{message}<button type="button" className="primary-button" disabled={busy || menu.length === 0} onClick={() => saveMenu(menu)}>{busy ? "Bitte warten…" : "Alles übernehmen"}</button></>}
          </ImportReview>
        </div>
      );
    }
    return (
      <div className="screen">
        <StepHeader step={2} onBack={goBack} />
        {reading.status === "failed"
          ? <ImportFailed error={reading.error} onRetry={() => read(barId, files)} onFiles={choose}><Link href={`/dashboard/bars/${barId}`} className="link-button">Von Hand eintragen</Link></ImportFailed>
          : <ImportProgress />}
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
          ? <><strong className="text-lg tracking-tight">barrechner.ch</strong><Link href={authenticated ? "/dashboard" : "/anmelden"} className="link-button no-underline">{authenticated ? "Meine Bars" : "Anmelden"}</Link></>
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
        <FileButton label={busy ? "Bitte warten…" : "Fotos oder PDF wählen"} disabled={busy} onFiles={choose} />
        <p className="muted text-center">{IMPORT_NOTE}</p>
        <button type="button" className="link-button no-underline" disabled={busy} onClick={() => choose([])}>Ohne Karte starten</button>
        {landing && <LegalLinks />}
      </div>
    </div>
  );
}

type AccountStepProps = {
  files: File[];
  busy: boolean;
  error: string;
  /** `true` if the login worked but the bar could not be created. The button then says "try again". */
  authenticated: boolean;
  onBack: () => void;
  onSubmit: (mode: "signup" | "login", email: string, password: string) => void;
};

/** Creates an account or logs in. */
function AccountStep({ files, busy, error, authenticated, onBack, onSubmit }: AccountStepProps) {
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const login = mode === "login";
  return (
    <form className="screen" onSubmit={(event: FormEvent) => { event.preventDefault(); onSubmit(mode, email, password); }}>
      <StepHeader step={1} onBack={onBack} />
      <main className="screen-body">
        <h1 className="screen-title">{login ? "Anmelden" : "Konto erstellen"}</h1>
        {files.length > 0 && <p className="file-chip"><Icon name="check" /><span className="min-w-0"><strong className="block truncate">{files.length === 1 ? files[0].name : `${files.length} Dateien`}</strong><span className="muted">{files.length === 1 ? "Wird" : "Werden"} gelesen, sobald du {login ? "angemeldet bist" : "ein Konto hast"}</span></span></p>}
        <label className="field-label">E-Mail<input type="email" name="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="field-input" /></label>
        <label className="field-label">Passwort<input type="password" name="password" minLength={login ? undefined : 8} autoComplete={login ? "current-password" : "new-password"} required placeholder={login ? undefined : "Mindestens 8 Zeichen"} value={password} onChange={(event) => setPassword(event.target.value)} className="field-input" /></label>
      </main>
      <div className="screen-actions">
        {error && <p role="alert" className="form-message error">{error}</p>}
        <button className="primary-button" disabled={busy}>{busy ? "Bitte warten…" : authenticated ? "Nochmals versuchen" : login ? "Anmelden" : "Weiter"}</button>
        {!login && <p className="muted text-center">Mit «Weiter» akzeptierst du die <a href="/agb" target="_blank" rel="noreferrer" className="underline">AGB</a>. So gehen wir mit deinen Daten um: <a href="/datenschutz" target="_blank" rel="noreferrer" className="underline">Datenschutz</a>.</p>}
        {login && <a href="/passwort-vergessen" target="_blank" rel="noreferrer" className="link-button">Passwort vergessen?</a>}
        <button type="button" className="link-button" onClick={() => setMode(login ? "signup" : "login")}>{login ? "Neues Konto erstellen" : "Ich habe schon ein Konto"}</button>
      </div>
    </form>
  );
}

type NameStepProps = {
  /** Values from an earlier visit to this step. Empty strings the first time. */
  saved: { name: string; slug: string };
  /** Progress of the menu that is read in the background. */
  reading: ImportState;
  busy: boolean;
  error: string;
  onBack: () => void;
  onSave: (name: string, slug: string) => void;
};

/** Asks for the name of the bar and derives a free address from it. The owner can change the address. */
function NameStep({ saved, reading, busy, error, onBack, onSave }: NameStepProps) {
  const [name, setName] = useState(saved.name);
  const [typedSlug, setTypedSlug] = useState<string | null>(saved.slug || null);
  const [editing, setEditing] = useState(false);
  const base = normalizeSlug(name);
  const derived = base.length >= 3 ? base : `${base || "meine"}-bar`;
  const wanted = typedSlug ?? derived;
  const check = useSlugCheck(wanted, saved.slug);
  // If the derived address is taken, use the suggestion. An address that the owner typed is never changed.
  const slug = typedSlug === null && check.status === "taken" && check.suggestion ? check.suggestion : wanted;
  const problem = slug === wanted && check.status === "taken";
  return (
    <form className="screen" onSubmit={(event) => { event.preventDefault(); onSave(name.trim(), normalizeSlug(slug)); }}>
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
            {reading.status === "ready" && <><span className="text-[#1f704c]"><Icon name="check" size={28} /></span><strong>{reading.proposal.categories.flatMap((category) => category.items).length} Getränke gefunden</strong></>}
            {reading.status === "failed" && <><span className="text-[#76501c]"><Icon name="warning" size={28} /></span><strong>Die Karte wurde nicht gelesen</strong></>}
          </div>
        )}
        <button className="primary-button" disabled={busy || !name.trim() || problem}>{busy ? "Bitte warten…" : "Weiter"}</button>
      </div>
    </form>
  );
}

/** Illustration for the start page. It shows a paper menu next to the calculator made from it. */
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
