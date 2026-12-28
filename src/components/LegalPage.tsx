import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "./ui";

/** Shown on the legal pages. Change it whenever one of the texts changes. */
const LAST_CHANGED = "28. Dezember 2026";

/** A long text with a title, used for the AGB and the privacy policy. */
export function LegalPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div className="screen">
      <header className="top-bar"><Link href="/" className="icon-button" aria-label="Zur Startseite"><Icon name="back" /></Link></header>
      <main className="screen-body legal-text">
        <h1 className="screen-title">{title}</h1>
        <p>{intro}</p>
        {children}
        <p className="muted">Stand: {LAST_CHANGED}</p>
      </main>
    </div>
  );
}

/** Name and contact details of the person who runs the site. */
export function Operator() {
  return <address className="not-italic">Manuel Strenge<br />8400 Winterthur, Schweiz<br /><a href="mailto:contact@strenge.ch">contact@strenge.ch</a></address>;
}
