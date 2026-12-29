import "server-only";
import { ServiceError } from "./errors";
import { logError } from "./log";

const DEFAULT_FROM = "Barrechner <noreply@barrechner.ch>";

export function assertEmailConfigured() {
  if (!process.env.RESEND_API_KEY && process.env.NODE_ENV === "production") {
    logError("email.config", new ServiceError("RESEND_API_KEY fehlt."));
    throw new Error("Der E-Mail-Versand ist noch nicht eingerichtet.");
  }
}

export async function sendPasswordResetEmail(to: string, link: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.info(`Passwort-Link für ${to}: ${link}`);
    return;
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM || DEFAULT_FROM,
      to: [to],
      subject: "Barrechner: Passwort zurücksetzen",
      text: `Mit diesem Link legst du ein neues Passwort für dein Barrechner-Konto fest. Er ist eine Stunde gültig:\n\n${link}\n\nFalls du das nicht angefordert hast, kannst du diese E-Mail ignorieren.`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new ServiceError(`Resend antwortet mit ${response.status}: ${(await response.text()).slice(0, 300)}`);
}
