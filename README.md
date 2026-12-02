# Sporty

Sportübergreifender Handy-Prototyp mit Sportkatalog, Feed und Trainingslog. Berlin ist die Ausgangsregion. Der Entdecken-Bereich enthält geprüfte Sportstätten, Produktlinks und ausgewählte offizielle Ranglisten. Community-Beiträge und Buchungsvorgänge sind als Demo verfügbar.

## Starten

```sh
npm ci
npm run dev
```

`npm run build` prüft die TypeScript-Typen und erstellt die Web-App im Ordner `dist`. Dieselbe Prüfung läuft auf GitHub für `main` und Pull Requests.

## Erster Rundgang

1. **Als Gast starten** und Sportarten aus dem Katalog auswählen oder eine eigene hinzufügen.
2. Über **Sport wechseln** eine eigene Sportwelt öffnen. Tennis priorisiert **Tennisplatz finden**, **Einzel & Doppel** und **Verein & Mannschaft**. Bei BJJ führen eigene Einstiege zu **Open Mats** und **Gyms**.
3. Unter **Orte & Buchung** geprüfte Sportstätten auf der Karte finden. Aktuelle Platzzeiten stehen beim Betreiber. **Buchung als Demo ausprobieren** öffnet die simulierte Buchung.
4. Trainingsplan und Logbuch sind aus der jeweiligen Sportwelt erreichbar. Tennis hat Felder für Übungen und Ergebnis, BJJ für Gi oder No-Gi, Technik und Runden. Schrittzahl, Strecke und Durchschnittspuls werden manuell erfasst.

Der Prototyp speichert Einstellungen und Trainingsdaten in diesem Browser. Apple/Google-Login, Kontaktsuche, Zahlungsvorgang, allgemeine Nachrichten, Prüfanfragen, externe Platzierungen und Turnierübertragungen sind Demo-Abläufe. Der Standortschritt kann die Browserfreigabe abfragen. Die genaue Koordinate wird weder gespeichert noch versendet. Kalenderexporte lassen sich als `.ics` herunterladen oder als Terminvorlage in Google Kalender öffnen. Profil → Demo zurücksetzen startet den Rundgang neu.

### Privates Testmatch

Der Zwei-Personen-Test nutzt das separate Supabase-Projekt und die Migration unter `supabase/migrations`. Der Web-Build liest die öffentliche Projekt-URL und den Publishable Key aus `VITE_SUPABASE_URL` und `VITE_SUPABASE_PUBLISHABLE_KEY`. Der Host-Schlüssel wird ausschließlich im Testmatch-Formular verwendet. Der Host erzeugt einen Gastlink. Für zwei echte Geräte muss dieselbe Vorschau auf beiden erreichbar sein.

## Öffentlicher Spielrunden-Pilot

Der öffentliche Web-Build startet unter `/` mit den Sportwelten, dem Demo-Feed und dem persönlichen Profil. Eigene Beiträge und Reaktionen liegen in der jeweiligen Browsersitzung. Unter `/mitspielen` verwaltet der Pilot echte, per Link geteilte Runden für Tennis und BJJ. Die gemeinsame Datenbank speichert Gruppen, Termine und Anfragen. Diese Verwaltung ist an die Browsersitzung gebunden. Die Web-App lässt sich zum Startbildschirm hinzufügen.

Die lokale Prüfung benötigt Node.js 22.13 oder neuer.

```sh
npm run build:pilot
npm run test:pilot
npx wrangler d1 migrations apply DB --local --config pilot/wrangler.json
npx wrangler dev --config pilot/wrangler.json
```

Der [Umsetzungsprompt](pilot/UMSETZUNGSPROMPT.md) enthält den vollständigen Ablauf und die Abnahmekriterien.

## Designquellen

Die Interessenauswahl und die optionale Kontaktsuche greifen Muster aus den dokumentierten Abläufen von [TikTok](https://support.tiktok.com/de/using-tiktok/exploring-videos/how-tiktok-recommends-content), dem [TikTok-Freunde-Tab](https://support.tiktok.com/en/using-tiktok/exploring-videos/friends-tab/) und [Instagrams Funktionen zum Vernetzen](https://about.fb.com/news/2025/08/new-instagram-features-help-you-connect/) auf. Bildmaterial und Icon-Familie wurden für Sporty erstellt.
