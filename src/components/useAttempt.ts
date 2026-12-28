"use client";

import { useState } from "react";

export const CONNECTION_ERROR = "Keine Verbindung. Bitte versuche es erneut.";

/** Runs work that talks to the server. What it returns, or a lost connection, is the error to show. */
export function useAttempt() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function attempt(work: () => Promise<string | void>) {
    setBusy(true);
    setError("");
    setError(await work().catch(() => CONNECTION_ERROR) ?? "");
    setBusy(false);
  }
  return { busy, error, attempt };
}
