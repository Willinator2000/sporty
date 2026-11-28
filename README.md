# Sporty

Interaktiver Handy-Prototyp für Tennis und Brazilian Jiu-Jitsu. Berlin ist die Ausgangsregion. Weitere Städte, Personen, Anbieter und sportliche Ergebnisse sind fiktive Beispiele.

## Starten

```sh
npm ci
npm run dev
```

`npm run build` prüft die TypeScript-Typen und erstellt die Web-App im Ordner `dist`. Dieselbe Prüfung läuft auf GitHub für `main` und Pull Requests.

## Erster Rundgang

1. **Als Gast starten**, Tennis und BJJ auswählen und den kurzen Guide durchgehen.
2. **Tennis** öffnen, Spielniveau angeben und unter **Mitspielen** ein offenes Match beitreten oder eine Anfrage stellen. Im **Host-Modus** lässt sich die Freigabe ausprobieren.
3. Über **Sport wechseln** zu BJJ wechseln. In **Entdecken** lassen sich Orte auf der Karte auswählen, eine Buchung durchtippen, Angebote ansehen, ein Turnier-Replay abspielen und Listen filtern.
4. **Profil → Admin-Terminal** öffnet die Design-Einstellungen. Mit `layout header` und `layout navigation` wechselt die Position des Sportwechsels. Das Terminal bietet auch vier auswählbare Logos. In den App-Einstellungen gibt es Hell und Dunkel sowie eine Vorschau der Sport-Icons.
5. Nach mindestens drei Interaktionen und kurzem Aufenthalt bietet Sporty an, die aktive Sportwelt künftig direkt zu öffnen. Die allgemeine Übersicht bleibt über das Sporty-Logo erreichbar.

Der Prototyp speichert Einstellungen und Testinteraktionen in diesem Browser. Apple/Google-Login, Kontaktsuche, Zahlungsvorgang, Nachrichten, Prüfanfragen, externe Platzierungen und Turnierübertragungen sind Demo-Abläufe. Der Standortschritt kann die Browserfreigabe abfragen. Die genaue Koordinate wird weder gespeichert noch versendet. Kalenderexporte lassen sich als `.ics` herunterladen oder als Terminvorlage in Google Kalender öffnen. Profil → Demo zurücksetzen startet den Rundgang neu.

## Designquellen

Die Interessenauswahl und die optionale Kontaktsuche greifen Muster aus den dokumentierten Abläufen von [TikTok](https://support.tiktok.com/de/using-tiktok/exploring-videos/how-tiktok-recommends-content), dem [TikTok-Freunde-Tab](https://support.tiktok.com/en/using-tiktok/exploring-videos/friends-tab/) und [Instagrams Funktionen zum Vernetzen](https://about.fb.com/news/2025/08/new-instagram-features-help-you-connect/) auf. Bildmaterial und Logoentwürfe wurden für Sporty erzeugt.
