/**
 * Links to the AGB and the privacy policy.
 *
 * They open in a new tab, so that a chosen menu file or an open order is not lost.
 *
 * @param origin - Address of the platform. Needed on the subdomains of the bars, which do not serve these pages.
 */
export default function LegalLinks({ origin = "", className = "" }: { origin?: string; className?: string }) {
  return (
    <nav aria-label="Rechtliches" className={`legal-links ${className}`}>
      <a href={`${origin}/datenschutz`} target="_blank" rel="noreferrer">Datenschutz</a>
      <a href={`${origin}/agb`} target="_blank" rel="noreferrer">AGB</a>
    </nav>
  );
}
