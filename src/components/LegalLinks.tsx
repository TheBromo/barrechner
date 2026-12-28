import type { ReactNode } from "react";

/**
 * Links to the AGB and the privacy policy.
 *
 * They open in a new tab, so that a chosen menu file is not lost. `children` are shown in front of them.
 */
export default function LegalLinks({ children }: { children?: ReactNode }) {
  return (
    <nav aria-label="Rechtliches" className="legal-links">
      {children}
      <a href="/datenschutz" target="_blank" rel="noreferrer">Datenschutz</a>
      <a href="/agb" target="_blank" rel="noreferrer">AGB</a>
    </nav>
  );
}
