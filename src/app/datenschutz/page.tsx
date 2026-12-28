import type { Metadata } from "next";
import { LegalPage, Operator } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Datenschutz", description: "Welche Daten Barrechner bearbeitet, wofür und wie lange." };

/**
 * Privacy policy under the Swiss data protection act (DSG).
 *
 * It describes what the code really does. Update it when a service, a retention period or the stored
 * data changes.
 */
export default function PrivacyPage() {
  return (
    <LegalPage title="Datenschutz" intro="Hier steht, welche Daten Barrechner bearbeitet, wofür und wie lange. Es gilt das Schweizer Datenschutzgesetz (DSG).">
      <section>
        <h2>Das Wichtigste</h2>
        <ul>
          <li>Wer nur den Rechner einer Bar benutzt, braucht kein Konto. Bestellungen bleiben auf dem Gerät.</li>
          <li>Von Barbetreibern speichern wir die E-Mail-Adresse, das verschlüsselte Passwort und die Angaben zur Bar.</li>
          <li>Es gibt keine Werbung, keine Besucherstatistik und kein Tracking. Wir verkaufen keine Daten.</li>
        </ul>
      </section>
      <section>
        <h2>1. Verantwortlich</h2>
        <Operator />
        <p>Fragen und Anliegen zum Datenschutz kannst du an diese E-Mail-Adresse schicken.</p>
      </section>
      <section>
        <h2>2. Beim Besuch der Website</h2>
        <p>Das gilt für barrechner.ch und für die Adressen der einzelnen Bars. Beim Aufruf fallen technische Daten an, zum Beispiel IP-Adresse, Zeitpunkt, aufgerufene Seite und Browsertyp. Unser Hosting-Anbieter Vercel braucht sie, um die Seite auszuliefern und zu schützen, und bewahrt sie für kurze Zeit in Protokollen auf.</p>
        <p>Gegen Missbrauch zählen wir, wie oft zum Beispiel eine Anmeldung versucht wird. Dafür speichern wir einen Prüfwert, der aus der IP-Adresse berechnet ist, und nicht die IP-Adresse selbst. Er wird nach spätestens zwei Tagen gelöscht.</p>
      </section>
      <section>
        <h2>3. Wenn du den Rechner einer Bar benutzt</h2>
        <p>Die laufende Bestellung wird nur im Browser deines Geräts gespeichert, damit sie nach einem Neuladen noch da ist. Der Rechner selbst wird dort ebenfalls abgelegt, damit er ohne Internet funktioniert. Wir erhalten weder Bestellungen noch Beträge. Du kannst beides löschen, indem du die Websitedaten im Browser löschst.</p>
      </section>
      <section>
        <h2>4. Wenn du ein Konto hast</h2>
        <p>Wir bearbeiten diese Daten, um dein Konto und deine Bars bereitzustellen:</p>
        <ul>
          <li><strong>Konto:</strong> E-Mail-Adresse, Zeitpunkt der Registrierung und Passwort. Das Passwort speichern wir nur als Hash, wir können es nicht lesen.</li>
          <li><strong>Bar:</strong> Name, Webadresse, Getränke, Preise, Farben und Bilder, auch frühere veröffentlichte Versionen.</li>
          <li><strong>Passwort vergessen:</strong> Wir senden dir einen Link per E-Mail. Er ist eine Stunde gültig.</li>
        </ul>
        <p>Eine veröffentlichte Bar ist öffentlich. Alle mit dem Link sehen Name, Getränke, Preise und Bilder. Auch hochgeladene Bilder sind über ihre Adresse öffentlich abrufbar.</p>
      </section>
      <section>
        <h2>5. Wenn du eine Getränkekarte hochlädst</h2>
        <p>Das Foto oder PDF wird zwischengespeichert und von der künstlichen Intelligenz von Mistral AI gelesen. Danach löschen wir die Datei. Bricht der Vorgang ab, wird sie beim nächsten täglichen Aufräumen gelöscht. Während des Lesens ist die Datei unter einer zufälligen, nicht veröffentlichten Adresse abrufbar.</p>
        <p>Mistral kann die Karte und das Ergebnis nach eigenen Angaben bis zu 30 Tage aufbewahren, um Missbrauch zu erkennen, und je nach Einstellung zur Verbesserung seiner Modelle verwenden. Lade deshalb nur Karten ohne Personendaten hoch. Du kannst die Getränke auch von Hand eintragen.</p>
      </section>
      <section>
        <h2>6. Cookies</h2>
        <p>Wir setzen ein einziges Cookie. Es heisst <code>barrechner_session</code>, hält dich nach der Anmeldung bis zu 90 Tage angemeldet und wird beim Abmelden gelöscht. Ohne Konto setzen wir kein Cookie. Einen Cookie-Banner braucht es deshalb nicht.</p>
      </section>
      <section>
        <h2>7. Wer Daten für uns bearbeitet</h2>
        <ul>
          <li><strong>Vercel Inc., USA:</strong> Hosting und Speicher für Bilder und Karten. Die Server stehen in Frankfurt, Deutschland.</li>
          <li><strong>Neon (Databricks, Inc.), USA:</strong> Datenbank mit Konten und Bars. Die Server stehen in Frankfurt, Deutschland.</li>
          <li><strong>Resend (Plus Five Five, Inc.), USA:</strong> Versand der E-Mail bei vergessenem Passwort. Bearbeitet wird sie in den USA.</li>
          <li><strong>Mistral AI, Frankreich:</strong> Lesen der Getränkekarten, standardmässig in der EU.</li>
        </ul>
        <p>Für Deutschland und Frankreich anerkennt die Schweiz einen angemessenen Datenschutz. Auch wenn die Server in der EU stehen, ist ein Zugriff aus den USA möglich. Vercel ist nach dem Swiss-U.S. Data Privacy Framework zertifiziert. Für Neon und Resend gelten die Standardvertragsklauseln der EU mit Anpassungen für die Schweiz.</p>
        <p>Sonst geben wir Daten nur weiter, wenn uns ein Gesetz dazu verpflichtet.</p>
        <p>Bis Dezember 2026 lief die Datenbank bei Supabase. Eine Sicherung der damaligen Konten und Bars kann dort noch für kurze Zeit liegen, bis wir sie löschen.</p>
      </section>
      <section>
        <h2>8. Wie lange wir Daten aufbewahren</h2>
        <ul>
          <li>Konto und Bars bleiben gespeichert, bis du sie löschst.</li>
          <li>Archivierte Bars löschen wir nach 30 Tagen samt Bildern.</li>
          <li>Bilder, die keine Bar mehr verwendet, löschen wir beim täglichen Aufräumen, frühestens nach einem Tag.</li>
          <li>Änderst du die Adresse einer Bar, leitet die alte noch 30 Tage weiter.</li>
        </ul>
        <p>Dein Konto löschst du unter «Deine Bars» mit «Konto löschen». Konto, Bars und Bilder werden dann sofort gelöscht. In Sicherungen und Protokollen unserer Anbieter können Daten noch für begrenzte Zeit vorhanden sein.</p>
      </section>
      <section>
        <h2>9. Deine Rechte</h2>
        <p>Du kannst Auskunft über deine Daten verlangen, sie berichtigen oder löschen lassen, sie in einem gängigen Format herausverlangen und der Bearbeitung widersprechen. Schreib uns dazu eine E-Mail. Du kannst dich auch an den Eidgenössischen Datenschutz- und Öffentlichkeitsbeauftragten (<a href="https://www.edoeb.admin.ch" target="_blank" rel="noreferrer">EDÖB</a>) wenden.</p>
      </section>
      <section>
        <h2>10. Sicherheit und Änderungen</h2>
        <p>Die Verbindung zur Website ist verschlüsselt, und nur du kannst deine Bars bearbeiten. Ändert sich, wie wir Daten bearbeiten, passen wir diese Seite an. Es gilt die Fassung, die hier steht.</p>
      </section>
      <p className="muted">Aufgebaut auf dem Datenschutz Generator Schweiz von Garçon Studios, von uns angepasst.</p>
    </LegalPage>
  );
}
