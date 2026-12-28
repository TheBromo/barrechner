export const GENERIC_ERROR = "Ein unerwarteter Fehler ist aufgetreten. Bitte versuche es erneut.";

/**
 * Turn an error into text that is safe to show to a user.
 *
 * Plain `Error`s come from our own code and are written for users. Subclasses such as
 * `DatabaseError`, `BlobError` and `TypeError` may leak internals and get a generic text.
 */
export function userMessage(error: unknown, fallback = GENERIC_ERROR): string {
  if (!(error instanceof Error)) return fallback;
  if ((error as { constraint?: unknown }).constraint === "bars_slug_key") return "Diese Adresse ist bereits vergeben.";
  if (error.constructor !== Error || "code" in error) return fallback;
  return error.message.trim() || fallback;
}
