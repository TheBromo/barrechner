"use client";

import { useCallback, useRef, useState } from "react";
import { saveDraftAction } from "@/app/dashboard/actions";
import { track } from "@/lib/analytics";
import type { BarConfig } from "@/lib/types";
import { CONNECTION_ERROR } from "./useAttempt";
import { useUnloadWarning } from "./useUnloadWarning";

/**
 * Holds the draft of a bar and saves every change automatically.
 *
 * Only one save runs at a time. Changes made in the meantime are saved right after it. If saving
 * fails, `error` contains a message and the next change or call to `flush` tries again.
 *
 * @param initial - The draft as it is stored on the server.
 */
export function useDraft(barId: string, initial: BarConfig) {
  const [config, setConfig] = useState(initial);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const latest = useRef(initial);
  const stored = useRef(initial);
  const pendingSave = useRef<Promise<boolean> | null>(null);

  /** Saves all open changes. Resolves to `false` if saving failed. */
  const flush = useCallback((): Promise<boolean> => {
    if (pendingSave.current) return pendingSave.current;
    if (stored.current === latest.current) return Promise.resolve(true);
    setSaving(true);
    pendingSave.current = (async () => {
      let problem = "";
      while (!problem && stored.current !== latest.current) {
        const next = latest.current;
        const result = await saveDraftAction(barId, JSON.stringify(next)).catch(() => ({ ok: false as const, error: CONNECTION_ERROR }));
        if (result.ok) stored.current = next;
        else problem = result.error;
      }
      pendingSave.current = null;
      if (problem) track("problem_shown", { message: problem });
      setError(problem);
      setSaving(false);
      return !problem;
    })();
    return pendingSave.current;
  }, [barId]);

  /** Changes the draft and saves it in the background. */
  const update = useCallback((next: BarConfig) => {
    latest.current = next;
    setConfig(next);
    void flush();
  }, [flush]);

  /** Replaces the draft with a version that is already stored on the server. */
  const reset = useCallback((next: BarConfig) => {
    latest.current = next;
    stored.current = next;
    setConfig(next);
    setError("");
  }, []);

  useUnloadWarning(saving || Boolean(error));
  return { config, update, reset, flush, error, saving };
}
