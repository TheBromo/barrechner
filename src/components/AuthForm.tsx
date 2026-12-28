"use client";

import Link from "next/link";
import { useActionState, useEffect } from "react";
import type { AuthState } from "@/app/auth/actions";
import { track } from "@/lib/analytics";
import LegalLinks from "./LegalLinks";
import { Icon } from "./ui";

type Props = {
  title: string;
  submitLabel: string;
  action: (state: AuthState, formData: FormData) => Promise<AuthState>;
  mode: "login" | "forgot" | "new-password";
  /** Token from the link in a reset email. Without it, the form also asks for the current password. */
  resetToken?: string;
};

/** Form for logging in, requesting a reset link and setting a new password. */
export default function AuthForm({ title, submitLabel, action, mode, resetToken }: Props) {
  const [state, formAction, pending] = useActionState(action, null);
  // A successful login leaves this page, so only failures arrive here.
  useEffect(() => { if (state?.error) track("problem_shown", { message: state.error }); }, [state]);
  return (
    <form action={formAction} className="screen">
      <header className="top-bar"><Link href={mode === "new-password" && !resetToken ? "/dashboard/bars" : mode === "forgot" ? "/anmelden" : "/"} aria-label="Zurück" className="icon-button"><Icon name="back" /></Link></header>
      <main className="screen-body">
        <h1 className="screen-title">{title}</h1>
        {mode !== "new-password" && <label className="field-label">E-Mail<input name="email" type="email" autoComplete="email" required className="field-input" /></label>}
        {resetToken && <input type="hidden" name="token" value={resetToken} />}
        {mode === "new-password" && !resetToken && <label className="field-label">Aktuelles Passwort<input name="currentPassword" type="password" autoComplete="current-password" required className="field-input" /></label>}
        {mode === "new-password" && <label className="field-label">Neues Passwort<input name="password" type="password" minLength={8} autoComplete="new-password" required className="field-input" placeholder="Mindestens 8 Zeichen" /></label>}
        {mode === "login" && <label className="field-label">Passwort<input name="password" type="password" autoComplete="current-password" required className="field-input" /></label>}
      </main>
      <div className="screen-actions">
        {state?.error && <p role="alert" className="form-message error">{state.error}</p>}
        {state?.success && <p role="status" className="form-message success">{state.success}</p>}
        <button disabled={pending} className="primary-button">{pending ? "Bitte warten…" : submitLabel}</button>
        {mode === "login" && <Link href="/passwort-vergessen" className="link-button">Passwort vergessen?</Link>}
        {mode === "login" && <Link href="/" className="link-button">Neue Bar erstellen</Link>}
        {mode === "login" && <LegalLinks />}
        {resetToken && <Link href="/passwort-vergessen" className="link-button">Neuen Link anfordern</Link>}
      </div>
    </form>
  );
}
