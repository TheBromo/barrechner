"use client";

import { useEffect, useState } from "react";

export type SlugCheck = { status: "checking" | "free" | "taken" | "invalid"; message: string; suggestion: string | null };

/** Asks the server whether an address is free, shortly after the last keystroke. `own` is the bar's current address. */
export function useSlugCheck(slug: string, own = ""): SlugCheck {
  const [result, setResult] = useState<SlugCheck & { slug: string }>({ slug: "", status: "checking", message: "", suggestion: null });
  const skip = slug.length < 3 || slug === own;
  useEffect(() => {
    if (skip) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/slug-availability?slug=${encodeURIComponent(slug)}`, { signal: controller.signal });
        const body = await response.json() as { available: boolean; error?: string; suggestion?: string | null };
        setResult({
          slug,
          status: body.available ? "free" : body.error ? "invalid" : "taken",
          message: body.available ? "" : body.error ?? "Diese Adresse ist schon vergeben.",
          suggestion: body.suggestion ?? null,
        });
      } catch { /* A later keystroke starts the next check, and the server checks again on saving. */ }
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [skip, slug]);

  if (slug === own && slug) return { status: "free", message: "", suggestion: null };
  if (slug.length < 3) return { status: "invalid", message: "Mindestens 3 Zeichen.", suggestion: null };
  return result.slug === slug ? result : { status: "checking", message: "", suggestion: null };
}
