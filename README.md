# Barrechner.ch

Multi-Tenant-Preisrechner für Vereinsfeste und kleine Bars. Besitzer verwalten bis zu fünf Bars auf `barrechner.ch`; jedes Barteam verwendet seinen öffentlichen, offline-fähigen Rechner unter `{barname}.barrechner.ch`.

## Ablauf

1. Auf der Startseite die Getränkekarte fotografieren oder als PDF wählen. Die Datei bleibt im Browser, bis das Konto besteht.
2. Konto erstellen oder anmelden, danach die Bar benennen. Die Karte wird währenddessen gelesen.
3. Unsichere Preise einzeln bestätigen, Farben wählen und veröffentlichen.
4. Link oder QR-Code mit dem Team teilen.

Danach bearbeiten Besitzer ihre Bar direkt im Rechner. Jede Änderung wird sofort als Entwurf gespeichert und erst mit **Änderungen veröffentlichen** für das Team sichtbar.

## Technik

- Next.js 16, React 19, TypeScript und Tailwind CSS 4
- Postgres bei Neon, angesprochen mit `pg`; die Tabellen stehen in `migrations/`
- Bilder und Barkarten-Uploads in Vercel Blob
- Eigene Anmeldung: bcrypt-Passwörter, Sitzungen in der Datenbank, Passwort-Links per Resend
- Barkarten-Import mit Mistral
- Vercel Wildcard-Domain und täglicher Cleanup-Job
- PostHog (EU) für Statistik, Fehler und Traces
- Service Worker für den zuletzt geladenen Rechner

## Lokal starten

1. Eine leere Postgres-Datenbank anlegen.
2. `.env.example` nach `.env.local` kopieren und mindestens `DATABASE_URL` eintragen.
3. Installieren, Tabellen anlegen und starten:

```bash
npm install
npm run db:migrate
npm run dev
```

Die Plattform läuft unter `http://localhost:3000`, lokale Bars unter `http://{slug}.localhost:3000`. Bilder und der Barkarten-Import brauchen zusätzlich Zugriff auf einen Blob-Store, der Import auch einen Mistral-Key. Ohne `RESEND_API_KEY` erscheinen Passwort-Links in der Konsole.

## Prüfen

```bash
npm test
npm run lint
npm run build
```

Die Tests führen die echten Migrationen in einem eingebetteten Postgres (PGlite) aus.

## Abhängigkeiten

Alle 14 Tage aktualisiert Claude die Abhängigkeiten und öffnet dafür einen Pull Request. `.npmrc` lässt dabei nur Versionen zu, die seit mindestens 7 Tagen veröffentlicht sind, weil manipulierte Pakete meist in den ersten Tagen auffallen. Das wirkt erst ab npm 11.10, ältere Versionen ignorieren die Einstellung. Mit einem älteren npm neue Pakete deshalb so hinzufügen:

```bash
npx npm@11 install <paket>
```

## Vercel einrichten

1. **Neon:** Unter **Storage** eine Neon-Datenbank in der Region Frankfurt anlegen und mit dem Projekt verbinden. Das setzt `DATABASE_URL`. Eigene Datenbank-Branches für Preview-Deployments aktivieren, damit Previews nie die Produktionsdaten verändern.
2. **Blob:** Unter **Storage** einen Blob-Store mit **öffentlichem** Zugriff anlegen und verbinden. Der Zugriffsmodus lässt sich später nicht ändern.
3. **Resend:** Die Domain `barrechner.ch` hinzufügen, die angezeigten DNS-Einträge setzen und den API-Key als `RESEND_API_KEY` eintragen. Einen anderen Absender setzt `EMAIL_FROM`.
4. `CRON_SECRET` und `MISTRAL_API_KEY` setzen. Vercel sendet das Secret automatisch an den täglichen Cleanup-Endpunkt.
5. **PostHog:** Unter **Settings > Project > Web analytics** «Enable cookieless tracking» einschalten, sonst verwirft PostHog alle Ereignisse aus dem Browser. Den Project Token (`phc_…`) als `NEXT_PUBLIC_POSTHOG_KEY` eintragen und neu deployen, weil er beim Build eingesetzt wird.
6. `barrechner.ch`, `www.barrechner.ch` und `*.barrechner.ch` zum Projekt hinzufügen. Für das Wildcard-Zertifikat die von Vercel verlangten Nameserver verwenden.

Der Barkarten-Import braucht bis zu 300 Sekunden (`maxDuration` in `src/app/api/menu-import/route.ts`). Der Vercel-Plan muss Funktionen mit dieser Laufzeit erlauben (mit Fluid Compute auch im Hobby-Plan der Fall).

## Deployments und Migrationen

Vercel führt vor jedem Build `npm run db:migrate` aus. Das wendet neue Dateien aus `migrations/` je in einer Transaktion an und merkt sie sich in `schema_migrations`. Schlägt eine Migration fehl, bricht der Build ab und die bisherige Version bleibt live. Weil die alte Version während des Builds noch läuft, müssen Migrationen mit ihr verträglich sein.

## Statistik und Fehler

Nur die Produktion sendet Daten an PostHog. Die Eigenschaft `area` trennt `calculator`, `admin` (Einrichtung, Anmeldung und Dashboard), `website` und `server`.

- **Nutzung:** `src/lib/analytics.ts` lädt PostHog im Hintergrund, ohne Cookies und Browser-Speicher. Dort stehen auch alle Ereignisse. Ohne Internet warten sie im Speicher der Seite und gehen verloren, wenn sie vorher geschlossen wird.
- **Fehler:** Im Browser automatisch, auf dem Server über `logError` und `onRequestError`. Erwartete Meldungen wie «Das Passwort ist falsch.» sind keine Fehler, sondern erscheinen als Ereignis `problem_shown`.
- **Feedback:** Der Text aus dem Rechner und von «Deine Bars» wird als Ereignis `feedback_sent` gespeichert, mit der Bar oder der E-Mail-Adresse des Besitzers. Ausserhalb der Produktion erscheint er nur in der Konsole.
- **Traces:** `src/lib/tracing.ts` sendet Anfragen, Datenbankabfragen und Aufrufe anderer Dienste. Ein Fehler auf dem Server trägt die `trace_id` seiner Anfrage.

Vor dem Senden entfernt `src/lib/telemetry.ts` Abfrageteile von Adressen (darin steht zum Beispiel das Token zum Zurücksetzen des Passworts), IDs und E-Mail-Adressen. `drink_sold` enthält jede Zeile einer abgeschlossenen Bestellung. Wird eine Bestellung zurückgeholt, folgen dieselben Zeilen mit negativer Anzahl, damit die Summen stimmen. Welche Daten erfasst werden, steht unter `/datenschutz`.

## Verkäufe für Barbesitzer

Unter `/dashboard/bars/{id}/verkauf` sehen Besitzer Umsatz, Getränke, Zahlungsart und Stunden pro Tag. Die Zahlen kommen aus der Tabelle `sales`, nicht aus PostHog, damit sie auch Verkäufe ohne Internet enthalten.

`src/lib/sales-outbox.ts` legt jede abgeschlossene Bestellung im Browser ab und sendet sie an `/api/sales`, sobald eine Verbindung besteht. Der Rechner braucht kein Konto, deshalb nimmt der Server nur Getränke-IDs und Anzahl entgegen und liest Namen und Preise aus der veröffentlichten Version. Wer den Link kennt, könnte trotzdem erfundene Bestellungen senden. Eine Bestellung zählt pro ID einmal und nach «Zurückholen» nicht mehr.

## TWINT-Code

Besitzer können im Editor unter «Einstellungen» ein Bild ihres eigenen TWINT-Codes wählen. `src/lib/twint.ts` liest den Code im Browser, das Bild wird nicht hochgeladen. Gespeichert wird nur der Text des Codes als `twintCode` in der Konfiguration der Bar, und der Rechner zeichnet ihn neu. Deshalb funktioniert die Anzeige auch ohne Internet.

Besitzer richten zuerst den Code ein. Der Editor erkennt die Plattform (`codeType`): [TWINT QR-Code-Sticker](https://www.twint.ch/geschaeftskunden/produkte/twint-vor-ort/qr-code-sticker/) (auch als Druckbogen), [TWINT Zahlungslink](https://www.twint.ch/geschaeftskunden/produkte/twint-im-onlineshop/zahlungslink/), RaiseNow, Payrexx oder einen anderen Code. Weitere Plattformen mit Zahlungslinks kommen in `LINK_PLATFORMS`. Die Logos in `public/platforms` stammen von den Anbietern: Payrexx aus der [Logo-Sammlung](https://payrexx.com/en-ch/downloads) (unverändert), RaiseNow aus dem [Press Kit](https://www.raisenow.com/en-ch/about/press) (Rand gekürzt) und das TWINT-Symbol aus dem npm-Paket `@raisenow/tamaro-core` (ausgeschnitten). TWINT erlaubt das Symbol ohne Schriftzug nur, wenn «TWINT» daneben geschrieben steht. Es braucht seinen schwarzen Hintergrund und rundum freien Platz, mindestens so viel wie die senkrechte Seite des Sechsecks (in Ausnahmen die Hälfte). Im Lauftext und in Knöpfen steht nur «TWINT» als Text. Danach wählen Besitzer einen von drei Abläufen. Abläufe, die mit dem Code nicht gehen, sind gesperrt und nennen den Grund:

1. **Nur Code zeigen:** Der Code bleibt unverändert, und der Gast gibt den Betrag selbst ein.
2. **Code mit Betrag** (`twintMode: "amount"`): Der Rechner hängt das Total an einen Zahlungslink und zeichnet für jede Bestellung einen eigenen Code.
3. **Bestellung mit Trinkgeld** (`twintMode: "order"`): Der Code führt auf `{barname}.barrechner.ch/bestellung`. Dort sieht der Gast seine Bestellung, wählt ein Trinkgeld und öffnet den Zahlungslink mit dem neuen Total. Die Adresse enthält nur die Version der Karte, Positionen und Anzahl (`src/lib/guest-order.ts`). Namen und Preise liest der Server aus dieser Version. Die Bestellung wird dafür nicht gespeichert, und das Trinkgeld erscheint nicht in den Verkäufen.

Die Abläufe 2 und 3 brauchen einen Zahlungslink von TWINT (`https://go.twint.ch/1/e/tw?tw=acq.…`), RaiseNow (`https://pay.raisenow.io/…`) oder dem Terminal von Payrexx (`https://….payrexx.com/…/vpos`).

Barrechner ist nicht mit TWINT verbunden und weiss nicht, ob eine Zahlung angekommen ist: Das Team bestätigt sie von Hand.

## Rechnung anpassen

Besitzer wählen im Editor unter «Einstellungen», was das Team in der Rechnung sieht: Bar, Rückgeld (Noten, Münzen und Betragsfeld), Karte und TWINT. Gespeichert wird nur, was ausgeblendet ist (`hiddenInBill`), deshalb zeigen bestehende Bars weiterhin alles. `src/lib/bill.ts` stellt sicher, dass immer eine Zahlungsart übrig bleibt.

## Daten und Sicherheit

Was mit Daten passiert, steht für Besucher unter `/datenschutz`, die Nutzungsregeln unter `/agb`. Beide Texte beschreiben das tatsächliche Verhalten: Neue Dienste, Cookies oder Aufbewahrungsfristen müssen dort nachgeführt werden.

Der Browser spricht nie direkt mit der Datenbank. Jede Abfrage zu einer Bar prüft in `src/lib/bars.ts` den angemeldeten Besitzer. Das Limit von fünf aktiven Bars, Adresswechsel und Veröffentlichungen laufen in Transaktionen.

Von Sitzungen und Passwort-Links speichert die Datenbank nur Hashes. Ein neues Passwort beendet alle Sitzungen des Kontos. Neue Konten funktionieren sofort, ihre E-Mail-Adresse wird nicht bestätigt.

Bilder werden nur akzeptiert, wenn sie für dieselbe Bar hochgeladen wurden; nicht mehr verwendete Bilder entfernt der tägliche Cleanup nach einem Tag. Hochgeladene Barkarten werden direkt nach der Erkennung gelöscht. Besitzer können ihr Konto unter **Deine Bars** samt allen Bars und Bildern löschen.

Laufende Bestellungen verlassen das Gerät nicht. Sie werden pro Bar und veröffentlichter Version im Browser gespeichert und bei einer Preislistenänderung sicher verworfen. Abgeschlossene Bestellungen gehen ohne Angaben zu Personen an die Statistik und in die Tabelle `sales`. Diese Verkäufe werden mit der Bar gelöscht.
