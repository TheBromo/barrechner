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
          <li>Wer nur den Rechner einer Bar benutzt, braucht kein Konto. Die laufende Bestellung bleibt auf dem Gerät.</li>
          <li>Abgeschlossene Bestellungen speichern wir ohne Angaben zu Personen, damit der Barbetreiber seine Verkäufe sieht.</li>
          <li>Von Barbetreibern speichern wir die E-Mail-Adresse, das verschlüsselte Passwort und die Angaben zur Bar.</li>
          <li>Wir messen ohne Cookies, wie Barrechner genutzt wird und wo Fehler auftreten. Dazu gehört auch, welche Getränke zu welchem Preis verkauft werden.</li>
          <li>Es gibt keine Werbung. Wir verkaufen keine Daten.</li>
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
        <p>Die laufende Bestellung wird nur im Browser deines Geräts gespeichert, damit sie nach einem Neuladen noch da ist. Der Rechner selbst wird dort ebenfalls abgelegt, damit er ohne Internet funktioniert. Du kannst beides löschen, indem du die Websitedaten im Browser löschst.</p>
        <p>Schliesst du eine Bestellung ab, speichern wir in unserer Datenbank die Getränke, ihre Grösse, Anzahl und Preise, den Zeitpunkt und ob bar, mit Karte oder mit TWINT bezahlt wurde. Holst du sie zurück, vermerken wir das. Der Barbetreiber sieht daraus in seinem Konto, was wann verkauft wurde. Ohne Internet wartet die Bestellung im Browser deines Geräts, bis es wieder online ist. Wer bestellt oder bedient hat und auf welchem Gerät, speichern wir dabei nicht. Dieselben Angaben gehen auch in unsere Statistik (siehe Abschnitt 6).</p>
        <p>Manche Bars zeigen dir einen Code, mit dem du deine Bestellung auf deinem Handy siehst und Trinkgeld geben kannst. Die Bestellung steht dabei in der Adresse der Seite. Wir speichern sie dafür nicht zusätzlich. Dein Trinkgeld und deine Zahlung sehen wir nicht. In der Statistik steht nur, dass jemand zur Zahlung gewechselt hat und ob ein Trinkgeld dabei war. Bezahlt wird beim Anbieter des Zahlungslinks, dort gilt dessen Datenschutzerklärung.</p>
      </section>
      <section>
        <h2>4. Wenn du ein Konto hast</h2>
        <p>Wir bearbeiten diese Daten, um dein Konto und deine Bars bereitzustellen:</p>
        <ul>
          <li><strong>Konto:</strong> E-Mail-Adresse, Zeitpunkt der Registrierung und Passwort. Das Passwort speichern wir nur als Hash, wir können es nicht lesen.</li>
          <li><strong>Bar:</strong> Name, Webadresse, Getränke, Preise, Farben, Bilder und der Inhalt deines TWINT-Codes oder dein Zahlungslink, auch frühere veröffentlichte Versionen.</li>
          <li><strong>Verkäufe:</strong> die abgeschlossenen Bestellungen aus dem Rechner deiner Bar (siehe Abschnitt 3). Nur du siehst sie in deinem Konto.</li>
          <li><strong>Passwort vergessen:</strong> Wir senden dir einen Link per E-Mail. Er ist eine Stunde gültig.</li>
        </ul>
        <p>Eine veröffentlichte Bar ist öffentlich. Alle mit dem Link sehen Name, Getränke, Preise, Bilder und den TWINT-Code oder Zahlungslink, falls du einen hinterlegst. Das Foto des Codes wird nur auf deinem Gerät gelesen und nicht hochgeladen. Ob ein Gast bezahlt hat, erfahren wir von TWINT oder dem Anbieter des Zahlungslinks nicht. Auch hochgeladene Bilder sind über ihre Adresse öffentlich abrufbar.</p>
      </section>
      <section>
        <h2>5. Wenn du eine Getränkekarte hochlädst</h2>
        <p>Das Foto oder PDF wird zwischengespeichert und von der künstlichen Intelligenz von Mistral AI gelesen. Danach löschen wir die Datei. Bricht der Vorgang ab, wird sie beim nächsten täglichen Aufräumen gelöscht. Während des Lesens ist die Datei unter einer zufälligen, nicht veröffentlichten Adresse abrufbar.</p>
        <p>Mistral kann die Karte und das Ergebnis nach eigenen Angaben bis zu 30 Tage aufbewahren, um Missbrauch zu erkennen. Die Verwendung zur Verbesserung seiner Modelle haben wir ausgeschaltet. Lade trotzdem nur Karten ohne Personendaten hoch. Du kannst die Getränke auch von Hand eintragen.</p>
      </section>
      <section>
        <h2>6. Statistik und Fehlermeldungen</h2>
        <p>Wir wollen wissen, welche Teile von Barrechner genutzt werden, wo jemand nicht weiterkommt und wann etwas nicht funktioniert. Dafür verwenden wir PostHog, auf barrechner.ch und in den Rechnern der Bars. Erfasst werden:</p>
        <ul>
          <li><strong>Nutzung:</strong> aufgerufene Seiten, die Seite, von der du kommst, Zeitpunkt, Browser, Gerätetyp, Bildschirmgrösse und Sprache, dazu einzelne Schritte wie «Bar veröffentlicht», «Karte eingelesen» oder «Bestellung abgeschlossen» und angezeigte Fehlermeldungen.</li>
          <li><strong>Verkäufe:</strong> die Getränke jeder abgeschlossenen Bestellung mit Grösse, Anzahl und Preis, das Total, die Zahlungsart, der Zeitpunkt und die Bar.</li>
          <li><strong>Bars:</strong> Name, Webadresse und interne Nummer jeder Bar, wann sie erstellt wurde und ob sie veröffentlicht oder archiviert ist. So sehen wir, welche Bars es gibt.</li>
          <li><strong>Fehler:</strong> technische Angaben zum Fehler und zur Stelle im Programm, auf dem Server auch die interne Nummer der betroffenen Bar.</li>
          <li><strong>Geschwindigkeit:</strong> wie lange unsere Server für eine Anfrage, eine Datenbankabfrage oder einen anderen Dienst brauchen.</li>
        </ul>
        <p>Dein Browser speichert dafür nichts, weder Cookies noch andere Kennungen. PostHog berechnet auf dem Server aus IP-Adresse, Browsertyp, Webadresse und einem täglich wechselnden Zufallswert einen Prüfwert, um Besuche zu zählen. Die IP-Adresse selbst wird nicht mit den Ereignissen gespeichert. Am nächsten Tag erkennen wir dich nicht wieder. Mit deinem Konto oder deiner E-Mail-Adresse verknüpfen wir die Statistik nicht. Aus den Verkäufen lässt sich aber der ungefähre Umsatz einer Bar ablesen. Wir geben diese Zahlen nicht an Dritte weiter, ausser an PostHog. Ausserdem zeichnen wir weder deinen Bildschirm noch auf, was du in Felder eintippst.</p>
        <p>Du kannst die Statistik im Browser ausschalten: Sendet er das Signal «Global Privacy Control» oder «Do Not Track», sendet er weder Nutzung, Verkäufe noch Fehler an PostHog. Die Verkäufe für den Barbetreiber (siehe Abschnitt 3) speichern wir trotzdem, weil seine Zahlen sonst nicht stimmen. Auch die Liste der Bars sowie Fehler und Geschwindigkeit auf unseren Servern erfassen wir weiterhin.</p>
      </section>
      <section>
        <h2>7. Wenn du uns Feedback schickst</h2>
        <p>Deinen Text speichern wir bei PostHog. Schickst du ihn aus dem Rechner einer Bar, steht die Adresse des Rechners dabei, sonst nichts über dich. Schickst du ihn angemeldet unter «Deine Bars», steht die E-Mail-Adresse deines Kontos dabei, damit wir antworten können. Mit der Statistik aus Abschnitt 6 verknüpfen wir dein Feedback nicht. Wir verwenden es nur, um dir zu antworten und Barrechner zu verbessern.</p>
      </section>
      <section>
        <h2>8. Cookies</h2>
        <p>Wir setzen ein einziges Cookie. Es heisst <code>barrechner_session</code>, hält dich nach der Anmeldung bis zu 90 Tage angemeldet und wird beim Abmelden gelöscht. Ohne Konto setzen wir kein Cookie. Auch die Statistik kommt ohne Cookies aus. Einen Cookie-Banner braucht es deshalb nicht.</p>
      </section>
      <section>
        <h2>9. Wer Daten für uns bearbeitet</h2>
        <ul>
          <li><strong>Vercel Inc., USA:</strong> Hosting und Speicher für Bilder und Karten. Die Server stehen in Frankfurt, Deutschland.</li>
          <li><strong>Neon (Databricks, Inc.), USA:</strong> Datenbank mit Konten, Bars und Verkäufen. Die Server stehen in Frankfurt, Deutschland.</li>
          <li><strong>Resend (Plus Five Five, Inc.), USA:</strong> Versand der E-Mail bei vergessenem Passwort. Bearbeitet wird sie in den USA.</li>
          <li><strong>Mistral AI, Frankreich:</strong> Lesen der Getränkekarten, standardmässig in der EU.</li>
          <li><strong>PostHog Inc., USA:</strong> Statistik mit Verkäufen und Namen der Bars, Feedback, Fehlermeldungen und Messung der Geschwindigkeit. Die Server stehen in Frankfurt, Deutschland.</li>
        </ul>
        <p>Für Deutschland und Frankreich anerkennt die Schweiz einen angemessenen Datenschutz. Auch wenn die Server in der EU stehen, ist ein Zugriff aus den USA möglich. Vercel und PostHog sind nach dem Swiss-U.S. Data Privacy Framework zertifiziert. Für Neon und Resend gelten die Standardvertragsklauseln der EU mit Anpassungen für die Schweiz.</p>
        <p>Sonst geben wir Daten nur weiter, wenn uns ein Gesetz dazu verpflichtet.</p>
      </section>
      <section>
        <h2>10. Wie lange wir Daten aufbewahren</h2>
        <ul>
          <li>Konto, Bars und Verkäufe bleiben gespeichert, bis du die Bar oder das Konto löschst.</li>
          <li>Archivierte Bars löschen wir nach 30 Tagen samt Bildern und Verkäufen.</li>
          <li>Bilder, die keine Bar mehr verwendet, löschen wir beim täglichen Aufräumen, frühestens nach einem Tag.</li>
          <li>Änderst du die Adresse einer Bar, leitet die alte noch 30 Tage weiter.</li>
          <li>Statistik, Feedback und Fehlermeldungen löscht PostHog nach einem Jahr.</li>
        </ul>
        <p>Dein Konto löschst du unter «Deine Bars» mit «Konto löschen». Konto, Bars, Verkäufe und Bilder werden dann sofort gelöscht. In Sicherungen und Protokollen unserer Anbieter können Daten noch für begrenzte Zeit vorhanden sein.</p>
      </section>
      <section>
        <h2>11. Deine Rechte</h2>
        <p>Du kannst Auskunft über deine Daten verlangen, sie berichtigen oder löschen lassen, sie in einem gängigen Format herausverlangen und der Bearbeitung widersprechen. Schreib uns dazu eine E-Mail. Du kannst dich auch an den Eidgenössischen Datenschutz- und Öffentlichkeitsbeauftragten (<a href="https://www.edoeb.admin.ch" target="_blank" rel="noreferrer">EDÖB</a>) wenden.</p>
      </section>
      <section>
        <h2>12. Sicherheit und Änderungen</h2>
        <p>Die Verbindung zur Website ist verschlüsselt, und nur du kannst deine Bars bearbeiten. Ändert sich, wie wir Daten bearbeiten, passen wir diese Seite an. Es gilt die Fassung, die hier steht.</p>
      </section>
      <p className="muted">Aufgebaut auf dem Datenschutz Generator Schweiz von Garçon Studios, von uns angepasst.</p>
    </LegalPage>
  );
}
