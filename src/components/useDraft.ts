"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { saveDraftAction } from "@/app/dashboard/actions";
import type { BarConfig } from "@/lib/types";

export const CONNECTION_ERROR = "Keine Verbindung. Bitte versuche es erneut.";

/** Holds the bar while it is edited and saves every change at once, one save after the other. */
export function useDraft(barId: string, initial: BarConfig) {
  const [config, setConfig] = useState(initial);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const latest = useRef(initial);
  const stored = useRef(initial);
  const running = useRef<Promise<boolean> | null>(null);

  /** Resolves to true once everything is stored. */
  const flush = useCallback((): Promise<boolean> => {
    if (running.current) return running.current;
    if (stored.current === latest.current) return Promise.resolve(true);
    setSaving(true);
    running.current = (async () => {
      let problem = "";
      while (!problem && stored.current !== latest.current) {
        const next = latest.current;
        const result = await saveDraftAction(barId, JSON.stringify(next)).catch(() => ({ ok: false as const, error: CONNECTION_ERROR }));
        if (result.ok) stored.current = next;
        else problem = result.error;
      }
      running.current = null;
      setError(problem);
      setSaving(false);
      return !problem;
    })();
    return running.current;
  }, [barId]);

  const change = useCallback((next: BarConfig) => {
    latest.current = next;
    setConfig(next);
    void flush();
  }, [flush]);

  /** Takes over a version the server already has. */
  const replace = useCallback((next: BarConfig) => {
    latest.current = next;
    stored.current = next;
    setConfig(next);
    setError("");
  }, []);

  const unsaved = saving || Boolean(error);
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    const retry = () => void flush();
    window.addEventListener("beforeunload", warn);
    window.addEventListener("online", retry);
    return () => { window.removeEventListener("beforeunload", warn); window.removeEventListener("online", retry); };
  }, [flush, unsaved]);

  return { config, change, replace, flush, error, saving };
}
