"use server";

import { after } from "next/server";
import { redirect, unstable_rethrow } from "next/navigation";
import {
  authenticate,
  consumePasswordReset,
  createPasswordReset,
  createUser,
  deleteUser,
  setPassword,
  validateEmail,
  validatePassword,
} from "@/lib/accounts";
import { DELETE_ACCOUNT_CONFIRMATION, currentUser, endSession, startSession } from "@/lib/auth";
import { deleteFiles, ownerFiles } from "@/lib/storage";
import { assertEmailConfigured, sendPasswordResetEmail } from "@/lib/email";
import { userMessage } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/rate-limit";
import { logError } from "@/lib/log";
import { emailLinkOrigin } from "@/lib/urls";

export type AuthState = { error?: string; success?: string } | null;

/** Handles the login form and opens the dashboard after a successful login. */
export async function signInAction(_state: AuthState, formData: FormData): Promise<AuthState> {
  const result = await authenticateAction("login", String(formData.get("email")), String(formData.get("password")));
  if (!result.ok) return { error: result.error };
  redirect("/dashboard");
}

/**
 * Logs in or creates an account, and starts a session.
 *
 * Unlike {@link signInAction}, it does not redirect. The setup needs this because the chosen menu file
 * exists only in the open page and would be lost.
 *
 * @returns `ok: false` with a German message for the user if it fails.
 */
export async function authenticateAction(mode: "signup" | "login", emailInput: string, passwordInput: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    if (mode === "login") {
      await enforceRateLimit("login", 8, 15 * 60);
      const user = await authenticate(validateEmail(emailInput), passwordInput);
      if (!user) return { ok: false, error: "E-Mail-Adresse oder Passwort ist falsch." };
      await startSession(user.id);
    } else {
      await enforceRateLimit("signup", 5, 60 * 60);
      await startSession((await createUser(validateEmail(emailInput), validatePassword(passwordInput))).id);
    }
    return { ok: true };
  } catch (error) {
    unstable_rethrow(error);
    logError(mode === "login" ? "auth.sign_in" : "auth.sign_up", error);
    return { ok: false, error: userMessage(error, mode === "login" ? "Anmeldung fehlgeschlagen." : "Registrierung fehlgeschlagen.") };
  }
}

export async function requestPasswordResetAction(_state: AuthState, formData: FormData): Promise<AuthState> {
  try {
    await enforceRateLimit("password-reset", 4, 60 * 60);
    const email = validateEmail(formData.get("email"));
    assertEmailConfigured();
    const token = await createPasswordReset(email);
    // Sent after the response, so its timing does not reveal whether the account exists.
    if (token) {
      after(() => sendPasswordResetEmail(email, `${emailLinkOrigin()}/passwort-neu?token=${token}`)
        .catch((error) => logError("auth.password_reset_email", error)));
    }
    return { success: "Falls ein Konto existiert, haben wir einen Link gesendet." };
  } catch (error) {
    unstable_rethrow(error);
    logError("auth.password_reset_request", error);
    return { error: userMessage(error, "Anfrage fehlgeschlagen.") };
  }
}

export async function updatePasswordAction(_state: AuthState, formData: FormData): Promise<AuthState> {
  try {
    await enforceRateLimit("password-update", 6, 60 * 60);
    const password = validatePassword(formData.get("password"));
    const token = String(formData.get("token") ?? "");
    let userId: string | null;
    if (token) {
      userId = await consumePasswordReset(token);
      if (!userId) throw new Error("Der Link ist abgelaufen. Bitte fordere einen neuen an.");
    } else {
      const user = await currentUser();
      if (!user) redirect("/anmelden");
      // A stolen session alone must not be enough to take over the account.
      if (!await authenticate(user.email, String(formData.get("currentPassword") ?? ""))) throw new Error("Das aktuelle Passwort ist falsch.");
      userId = user.id;
    }
    await setPassword(userId, password);
    await startSession(userId);
  } catch (error) {
    unstable_rethrow(error);
    logError("auth.password_update", error);
    return { error: userMessage(error, "Passwort konnte nicht geändert werden.") };
  }
  redirect("/dashboard");
}

export async function deleteAccountAction(_state: AuthState, formData: FormData): Promise<AuthState> {
  try {
    await enforceRateLimit("delete-account", 5, 60 * 60);
    const user = await currentUser();
    if (!user) redirect("/anmelden");
    if (String(formData.get("confirm") ?? "").trim() !== DELETE_ACCOUNT_CONFIRMATION) {
      throw new Error(`Bitte gib zur Bestätigung «${DELETE_ACCOUNT_CONFIRMATION}» ein.`);
    }
    if (!await authenticate(user.email, String(formData.get("password") ?? ""))) throw new Error("Das Passwort ist falsch.");
    // Database rows cascade with the user; stored files do not, so remove them first.
    await deleteFiles(await ownerFiles(user.id));
    await deleteUser(user.id);
    await endSession();
  } catch (error) {
    unstable_rethrow(error);
    logError("auth.delete_account", error);
    return { error: userMessage(error, "Das Konto konnte nicht gelöscht werden.") };
  }
  redirect("/konto-geloescht");
}

export async function signOutAction() {
  await endSession();
  redirect("/");
}
