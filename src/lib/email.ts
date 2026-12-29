import "server-only";
import { ServiceError } from "./errors";
import { logError } from "./log";
import { tenantOrigin } from "./urls";

const DEFAULT_FROM = "Barrechner <noreply@barrechner.ch>";

/** Receives the feedback, unless `FEEDBACK_EMAIL` is set. The address needs a mailbox or forwarding. */
const DEFAULT_FEEDBACK_TO = "noreply@barrechner.ch";

export function assertEmailConfigured() {
  if (!process.env.RESEND_API_KEY && process.env.NODE_ENV === "production") {
    logError("email.config", new ServiceError("RESEND_API_KEY fehlt."));
    throw new Error("Der E-Mail-Versand ist noch nicht eingerichtet.");
  }
}

type Email = { to: string; subject: string; text: string; replyTo?: string };

/** Sends an email with Resend. Without an API key, it only prints the email to the console. */
async function sendEmail({ to, subject, text, replyTo }: Email) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.info(`E-Mail an ${to}: ${subject}\n${text}`);
    return;
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM || DEFAULT_FROM,
      to: [to],
      subject,
      text,
      ...(replyTo ? { reply_to: replyTo } : {}),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new ServiceError(`Resend antwortet mit ${response.status}: ${(await response.text()).slice(0, 300)}`);
}

export async function sendPasswordResetEmail(to: string, link: string) {
  await sendEmail({
    to,
    subject: "Barrechner: Passwort zurücksetzen",
    text: `Mit diesem Link legst du ein neues Passwort für dein Barrechner-Konto fest. Er ist eine Stunde gültig:\n\n${link}\n\nFalls du das nicht angefordert hast, kannst du diese E-Mail ignorieren.`,
  });
}

/** Where feedback comes from: the calculator of a bar, or a signed-in owner. */
export type FeedbackSource = { slug: string } | { ownerEmail: string };

/** Sends feedback to the operator, who can answer an owner by replying to the email. */
export async function sendFeedbackEmail(message: string, source: FeedbackSource) {
  const fromTeam = "slug" in source;
  await sendEmail({
    to: process.env.FEEDBACK_EMAIL || DEFAULT_FEEDBACK_TO,
    subject: fromTeam ? `Barrechner: Feedback aus dem Rechner «${source.slug}»` : "Barrechner: Feedback eines Barbetreibers",
    text: `${message}\n\n--\n${fromTeam ? `Rechner: ${tenantOrigin(source.slug)}` : `Konto: ${source.ownerEmail}`}`,
    ...(fromTeam ? {} : { replyTo: source.ownerEmail }),
  });
}
