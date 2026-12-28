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
  if (!isExpected(error)) return fallback;
  return error.message.trim() || fallback;
}

/** Tells whether our own code threw the error to explain something to the user, for example a wrong password. */
export function isExpected(error: unknown): boolean {
  return error instanceof Error && error.constructor === Error && !("code" in error);
}

/** A failure that the operator has to know about, such as an outage of another service. Users get a generic text. */
export class ServiceError extends Error {
  readonly name = "ServiceError";
}
