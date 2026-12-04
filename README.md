# Sporty

Sporty verbindet einen gemeinsamen Sport-Feed mit Spielrunden, Berliner Sportstätten und offiziellen Ergebnisquellen. Die Sportwelten für Tennis und Brazilian Jiu-Jitsu ergänzen den allgemeinen Sportkatalog um eigene Einstiege.

## Starten

```sh
npm ci
npm run dev
```

`npm run build` prüft TypeScript und erstellt den eigenständigen Entwicklungsclient im Ordner `dist`. Der gemeinsame Feed, die Kontoanmeldung und Spielrunden benötigen den integrierten Worker.

## Erster Rundgang

1. **Als Gast starten** und Sportarten aus dem Katalog auswählen oder eine eigene hinzufügen.
2. Im **Feed** Texte, Fragen, Fotos oder Einladungen veröffentlichen. Beiträge können auf anderen Geräten gelesen und gelikt werden. Nachrichten bleiben auf die beiden beteiligten Profile beschränkt.
3. Über **Sport wechseln** die passende Sportwelt öffnen. Tennis stellt Plätze und Bestenlisten in den Vordergrund. Bei BJJ führen die Einstiege zu **Open Mats** und **Gyms**.
4. Unter **Entdecken** geprüfte Sportstätten auf der Karte finden. Aktuelle Verfügbarkeit und Buchung stehen beim Anbieter.
5. Unter **Profil** eine Chrom-Trophäe öffnen und drehen. Die offizielle Quelle steht in der Detailansicht. Ein eigener Nachweis wird über das Sporty-Konto eingereicht und durch eine berechtigte Person geprüft.

Geräteeinstellungen, gespeicherte Beiträge und Trainingsdaten verbleiben im Browser. Der Standortschritt kann die Browserfreigabe abfragen. Die genaue Koordinate wird weder gespeichert noch versendet. Kalenderexporte lassen sich als `.ics` herunterladen oder als Terminvorlage in Google Kalender öffnen.

### Privates Testmatch

Der Zwei-Personen-Test nutzt das separate Supabase-Projekt und die Migration unter `supabase/migrations`. Der Web-Build liest die öffentliche Projekt-URL und den Publishable Key aus `VITE_SUPABASE_URL` und `VITE_SUPABASE_PUBLISHABLE_KEY`. Der Host-Schlüssel wird ausschließlich im Testmatch-Formular verwendet. Der Host erzeugt einen Gastlink. Für zwei echte Geräte muss dieselbe Vorschau auf beiden erreichbar sein.

## Integrierter Web-Build

Der Worker liefert unter `/` die Sportwelten und Community und unter `/mitspielen` die teilbaren Runden für Tennis und BJJ in Berlin. D1 speichert den Feed, Reaktionen, Nachrichten, Nachweise, Gruppen, Termine und Anfragen. Gäste erhalten eine browsergebundene Identität. Angemeldete Sporty-Konten nutzen ihre Community-Identität geräteübergreifend. Die bisherige Rundenverwaltung verwendet weiterhin die Browsersitzung. Sporty lässt sich zum Startbildschirm hinzufügen.

Die verfügbaren Anmeldeanbieter richten sich nach den konfigurierten OAuth-Anbietern des jeweiligen Hosts. Für die Rolle zur Prüfung von Nachweisen wird `SPORTY_MODERATOR_ACCOUNT_IDS` mit einer kommagetrennten Liste der autorisierten Google-Sporty-Konto-UUIDs konfiguriert. Erst eine Prüfentscheidung ordnet einer Person eine verifizierte Trophäe zu. Eine Ergebnisliste allein belegt keine Identität.

Die lokale Prüfung benötigt Node.js 22.13 oder neuer. Wrangler verwendet die Migrationen im Stammordner `drizzle/`.

```sh
npm run build:pilot
npm run test:pilot
npx wrangler d1 migrations apply DB --local --config pilot/wrangler.json
npx wrangler dev --config pilot/wrangler.json
```

Der eigenständige Entwicklungsclient dient weiterhin der Arbeit an Komponenten. Die gemeinsam nutzbaren Funktionen lassen sich mit der Wrangler-Vorschau in zwei getrennten Browserprofilen prüfen.

## Designquellen

Die Gestaltung greift die lesbare Chronologie aus [Instagram](https://about.fb.com/news/2022/03/two-new-ways-to-control-your-instagram-feed/), den Medienfokus aus [TikTok](https://support.tiktok.com/en/using-tiktok/exploring-videos/how-tiktok-recommends-content) und den Bezug des [Strava-Clubfeeds](https://support.strava.com/en-us/articles/15402172-clubs-on-strava) zum jeweiligen Sport auf. Die Hauptnavigation folgt den Regeln für [Apple-Tab-Leisten](https://developer.apple.com/design/human-interface-guidelines/tab-bars).
