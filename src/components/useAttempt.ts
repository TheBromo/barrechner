"use client";

import { useState } from "react";
import { track } from "@/lib/analytics";

/** Message for the user when the server cannot be reached. */
export const CONNECTION_ERROR = "Keine Verbindung. Bitte versuche es erneut.";

/**
 * Runs server requests and keeps track of their progress and errors.
 *
 * Pass a function to `attempt`. If it returns a message, the message becomes `error`. If it throws,
 * `error` is {@link CONNECTION_ERROR}. While it runs, `busy` is `true`.
 *
 * @param connectionError - Replaces {@link CONNECTION_ERROR}, for users who read another language.
 *
 * @example
 * const { busy, error, attempt } = useAttempt();
 * const publish = () => attempt(async () => {
 *   const result = await publishBarAction(barId);
 *   if (!result.ok) return result.error;
 * });
 */
export function useAttempt(connectionError = CONNECTION_ERROR) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function attempt(work: () => Promise<string | void>) {
    setBusy(true);
    setError("");
    const problem = await work().catch(() => connectionError) ?? "";
    if (problem) track("problem_shown", { message: problem });
    setError(problem);
    setBusy(false);
  }
  return { busy, error, attempt };
}
