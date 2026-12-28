"use client";

import { useEffect, useState } from "react";

/** Result of {@link useSlugCheck}. */
export type SlugCheck = {
  /** `taken` also covers addresses that are too short or not allowed. */
  status: "checking" | "free" | "taken";
  /** Explains in German why the address cannot be used. Empty for the other states. */
  message: string;
  /** A similar address that is free, if there is one. */
  suggestion: string | null;
};

/**
 * Checks whether an address is free while the owner is typing.
 *
 * The server is asked shortly after the last change.
 *
 * @param slug - The address to check.
 * @param currentSlug - The address the bar already has. It always counts as free.
 */
export function useSlugCheck(slug: string, currentSlug = ""): SlugCheck {
  const [result, setResult] = useState<SlugCheck & { slug: string }>({ slug: "", status: "checking", message: "", suggestion: null });
  const skip = slug.length < 3 || slug === currentSlug;
  useEffect(() => {
    if (skip) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/slug-availability?slug=${encodeURIComponent(slug)}`, { signal: controller.signal });
        const body = await response.json() as { available: boolean; error?: string; suggestion?: string | null };
        setResult({
          slug,
          status: body.available ? "free" : "taken",
          message: body.available ? "" : body.error ?? "Diese Adresse ist schon vergeben.",
          suggestion: body.suggestion ?? null,
        });
      } catch { /* The next change starts a new check, and the server checks the address again when it is saved. */ }
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [skip, slug]);

  if (slug === currentSlug && slug) return { status: "free", message: "", suggestion: null };
  if (slug.length < 3) return { status: "taken", message: "Mindestens 3 Zeichen.", suggestion: null };
  return result.slug === slug ? result : { status: "checking", message: "", suggestion: null };
}
