/** Longest feedback that is accepted, in characters. */
export const MAX_FEEDBACK_LENGTH = 2000;

/** Returns the text without surrounding space. Throws a German message for the user if it is empty or too long. */
export function validateFeedback(value: unknown): string {
  const message = typeof value === "string" ? value.trim() : "";
  if (!message) throw new Error("Bitte schreib uns zuerst etwas.");
  if (message.length > MAX_FEEDBACK_LENGTH) throw new Error(`Bitte kürze den Text auf ${MAX_FEEDBACK_LENGTH} Zeichen.`);
  return message;
}
