/**
 * Links to the AGB and the privacy policy.
 *
 * They open in a new tab, so that a chosen menu file is not lost.
 */
export default function LegalLinks() {
  return (
    <nav aria-label="Rechtliches" className="legal-links">
      <a href="/datenschutz" target="_blank" rel="noreferrer">Datenschutz</a>
      <a href="/agb" target="_blank" rel="noreferrer">AGB</a>
    </nav>
  );
}
