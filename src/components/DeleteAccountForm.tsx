"use client";

import { useActionState, useEffect } from "react";
import { deleteAccountAction } from "@/app/auth/actions";
import { track } from "@/lib/analytics";

/** Asks for the password and a typed confirmation before the account is deleted. */
export default function DeleteAccountForm({ confirmation }: { confirmation: string }) {
  const [state, formAction, pending] = useActionState(deleteAccountAction, null);
  useEffect(() => { if (state?.error) track("problem_shown", { message: state.error }); }, [state]);
  return (
    <form action={formAction} className="grid gap-5">
      <label className="field-label">Passwort
        <input name="password" type="password" autoComplete="current-password" required className="field-input" />
      </label>
      <label className="field-label">Zur Bestätigung «{confirmation}» eingeben
        <input name="confirm" required autoComplete="off" className="field-input" pattern={confirmation} />
      </label>
      {state?.error && <p role="alert" className="form-message error">{state.error}</p>}
      <button disabled={pending} className="primary-button danger">{pending ? "Wird gelöscht…" : "Konto endgültig löschen"}</button>
    </form>
  );
}
