import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, Operator } from "@/components/LegalPage";

export const metadata: Metadata = { title: "AGB", description: "Die Regeln für die Nutzung von Barrechner." };

/** Terms of use under Swiss law. */
export default function TermsPage() {
  return (
    <LegalPage title="AGB" intro="Diese Allgemeinen Geschäftsbedingungen gelten für alle, die Barrechner nutzen, mit oder ohne Konto.">
      <section>
        <h2>1. Betreiber</h2>
        <Operator />
      </section>
      <section>
        <h2>2. Was Barrechner bietet</h2>
        <p>Mit Barrechner erstellst du aus deiner Getränkekarte einen Preisrechner und teilst ihn mit deinem Team. Der Dienst ist gratis. Barrechner ist eine Rechenhilfe. Er ist keine Registrierkasse, führt keine Buchhaltung und wickelt keine Zahlungen ab. «Mit Karte bezahlt» schliesst nur die Bestellung im Rechner ab. In deinem Konto siehst du, was dein Team im Rechner abgeschlossen hat. Diese Zahlen können unvollständig oder falsch sein und ersetzen keine Abrechnung.</p>
      </section>
      <section>
        <h2>3. Dein Konto</h2>
        <p>Um eine Bar zu erstellen, brauchst du ein Konto mit einer E-Mail-Adresse, die dir gehört. Halte dein Passwort geheim. Mit dem Erstellen des Kontos akzeptierst du diese AGB. Dein Team braucht kein Konto.</p>
      </section>
      <section>
        <h2>4. Preise prüfen</h2>
        <p>Die Getränkekarte wird automatisch gelesen. Dabei können Fehler passieren. Prüfe alle Getränke und Preise, bevor du die Bar veröffentlichst und nach jeder Änderung. Für die Preise, die dein Team verlangt, und für gesetzliche Vorgaben beim Ausschank, zum Beispiel Preisangaben und Jugendschutz, bist du verantwortlich.</p>
      </section>
      <section>
        <h2>5. Deine Inhalte</h2>
        <p>Deine Karten, Texte und Bilder gehören weiterhin dir. Du erlaubst uns, sie zu speichern, zu verarbeiten und anzuzeigen, soweit das für den Dienst nötig ist. Du bestätigst, dass du sie verwenden darfst.</p>
        <p>Nicht erlaubt sind rechtswidrige, beleidigende oder irreführende Inhalte, Namen und Webadressen, die Rechte anderer verletzen, sowie Versuche, den Dienst zu stören oder Schutzmassnahmen zu umgehen.</p>
      </section>
      <section>
        <h2>6. Verfügbarkeit</h2>
        <p>Wir geben uns Mühe, garantieren aber nicht, dass Barrechner immer und fehlerfrei läuft. Öffne den Rechner vor dem Fest einmal auf jedem Gerät, damit er auch ohne Internet funktioniert, und halte eine gedruckte Preisliste bereit. Wir dürfen den Dienst ändern oder einstellen. Eine Einstellung kündigen wir nach Möglichkeit frühzeitig an.</p>
      </section>
      <section>
        <h2>7. Haftung</h2>
        <p>Wir haften unbeschränkt für Schäden, die wir absichtlich oder grobfahrlässig verursachen, und überall dort, wo das Gesetz es zwingend vorschreibt. Jede weitere Haftung ist ausgeschlossen, soweit das Gesetz es zulässt. Das betrifft insbesondere falsch gelesene Preise, Rechenfehler, entgangene Einnahmen, Ausfälle und verlorene Daten.</p>
      </section>
      <section>
        <h2>8. Ende der Nutzung</h2>
        <p>Du kannst dein Konto jederzeit löschen. Wir dürfen Bars und Konten sperren oder löschen, wenn sie gegen diese AGB oder das Gesetz verstossen. Wenn möglich, informieren wir dich vorher.</p>
      </section>
      <section>
        <h2>9. Datenschutz</h2>
        <p>Welche Daten wir bearbeiten, steht unter <Link href="/datenschutz">Datenschutz</Link>.</p>
        <p>Um Barrechner zu verbessern und Fehler zu finden, werten wir ohne Cookies aus, wie der Dienst genutzt wird. Das gilt auch für den Rechner deiner Bar. Dabei erfassen wir auch, welche Getränke dein Team zu welchem Preis verkauft. Die Verkäufe deiner Bar speichern wir ausserdem, damit du sie in deinem Konto siehst. Dein Team findet die Datenschutzseite im Rechner unter «Info».</p>
      </section>
      <section>
        <h2>10. Änderungen</h2>
        <p>Wir dürfen diese AGB anpassen. Über wichtige Änderungen informieren wir Personen mit einem Konto vorher in geeigneter Form. Wer nicht einverstanden ist, kann sein Konto löschen.</p>
      </section>
      <section>
        <h2>11. Recht und Gerichtsstand</h2>
        <p>Es gilt Schweizer Recht. Gerichtsstand ist Winterthur, soweit das Gesetz keinen anderen Gerichtsstand zwingend vorschreibt. Ist eine Bestimmung ungültig, gelten die übrigen weiter.</p>
      </section>
    </LegalPage>
  );
}
