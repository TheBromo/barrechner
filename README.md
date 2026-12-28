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

## Vercel einrichten

1. **Neon:** Unter **Storage** eine Neon-Datenbank in der Region Frankfurt anlegen und mit dem Projekt verbinden. Das setzt `DATABASE_URL`. Eigene Datenbank-Branches für Preview-Deployments aktivieren, damit Previews nie die Produktionsdaten verändern.
2. **Blob:** Unter **Storage** einen Blob-Store mit **öffentlichem** Zugriff anlegen und verbinden. Der Zugriffsmodus lässt sich später nicht ändern.
3. **Resend:** Die Domain `barrechner.ch` hinzufügen, die angezeigten DNS-Einträge setzen und den API-Key als `RESEND_API_KEY` eintragen. Einen anderen Absender setzt `EMAIL_FROM`.
4. `CRON_SECRET` und `MISTRAL_API_KEY` setzen. Vercel sendet das Secret automatisch an den täglichen Cleanup-Endpunkt.
5. `barrechner.ch`, `www.barrechner.ch` und `*.barrechner.ch` zum Projekt hinzufügen. Für das Wildcard-Zertifikat die von Vercel verlangten Nameserver verwenden.

Der Barkarten-Import braucht bis zu 300 Sekunden (`maxDuration` in `src/app/api/menu-import/route.ts`). Der Vercel-Plan muss Funktionen mit dieser Laufzeit erlauben (mit Fluid Compute auch im Hobby-Plan der Fall).

## Deployments und Migrationen

Vercel führt vor jedem Build `npm run db:migrate` aus. Das wendet neue Dateien aus `migrations/` je in einer Transaktion an und merkt sie sich in `schema_migrations`. Schlägt eine Migration fehl, bricht der Build ab und die bisherige Version bleibt live. Weil die alte Version während des Builds noch läuft, müssen Migrationen mit ihr verträglich sein.

### Umzug von Supabase

Solange die Supabase-Variablen im Projekt gesetzt sind, übernimmt der erste Build mit einer neuen Datenbank einmalig alle Konten, Bars, Versionen, Weiterleitungen und Bilder (`scripts/import-supabase.mjs`). Passwörter bleiben gültig, angemeldete Besitzer müssen sich neu anmelden. An Supabase ändert die Übernahme nichts.

1. Neon, Blob und Resend wie oben einrichten, Supabase verbunden lassen. Das Supabase-Projekt darf nicht pausiert sein.
2. Falls `supabase_POSTGRES_URL_NON_POOLING` fehlt, die Verbindungsadresse des Session-Poolers als `SUPABASE_DB_URL` setzen.
3. Deployen. Änderungen, die Besitzer während dieses Builds an ihren Bars machen, gehen verloren.
4. Bars prüfen, danach Supabase in Vercel und GitHub trennen und `scripts/import-supabase.mjs` samt Aufruf entfernen.

## Daten und Sicherheit

Der Browser spricht nie direkt mit der Datenbank. Jede Abfrage zu einer Bar prüft in `src/lib/bars.ts` den angemeldeten Besitzer. Das Limit von fünf aktiven Bars, Adresswechsel und Veröffentlichungen laufen in Transaktionen.

Von Sitzungen und Passwort-Links speichert die Datenbank nur Hashes. Ein neues Passwort beendet alle Sitzungen des Kontos. Neue Konten funktionieren sofort, ihre E-Mail-Adresse wird nicht bestätigt.

Bilder werden nur akzeptiert, wenn sie für dieselbe Bar hochgeladen wurden; nicht mehr verwendete Bilder entfernt der tägliche Cleanup nach einem Tag. Hochgeladene Barkarten werden direkt nach der Erkennung gelöscht. Besitzer können ihr Konto unter **Deine Bars** samt allen Bars und Bildern löschen.

Bestellungen verlassen das Gerät nicht. Sie werden pro Bar und veröffentlichter Version im Browser gespeichert und bei einer Preislistenänderung sicher verworfen.
