# Sporty

Sportübergreifender Handy-Prototyp mit Sportkatalog, gemeinsamem Feed und Trainingslog. Tennis und Brazilian Jiu-Jitsu haben zusätzliche Beispieldaten und sportartspezifische Eingabefelder. Berlin ist die Ausgangsregion. Orte, Verfügbarkeiten, Personen und sportliche Ergebnisse sind fiktive Beispiele.

## Starten

```sh
npm ci
npm run dev
```

`npm run build` prüft die TypeScript-Typen und erstellt die Web-App im Ordner `dist`. Dieselbe Prüfung läuft auf GitHub für `main` und Pull Requests.

## Erster Rundgang

1. **Als Gast starten** und Sportarten aus dem Katalog auswählen oder eine eigene hinzufügen.
2. Unter **Training** Einheiten planen oder direkt erfassen. Tennis hat Felder für Übungen und Ergebnis, BJJ für Gi oder No-Gi, Technik und Runden. Schrittzahl, Strecke und Durchschnittspuls können manuell erfasst werden.
3. Über **Sport wechseln** Tennis öffnen. **Freie Plätze** zeigt Demo-Verfügbarkeiten mit Datum, Startzeit und Anfängerfilter. **Mitspielen** führt in die lokale Match-Demo mit Teilnahmeanfrage und Host-Modus.
4. Die Übersicht kombiniert das nächste Training mit dem gemeinsamen Feed und einer Verknüpfung zu Sportevents. Im Feed lassen sich Beiträge nach Gefolgt, Clips und Gespeichert filtern.

Der Prototyp speichert Einstellungen und Testinteraktionen in diesem Browser. Apple/Google-Login, Kontaktsuche, Zahlungsvorgang, Nachrichten, Prüfanfragen, externe Platzierungen und Turnierübertragungen sind Demo-Abläufe. Der Standortschritt kann die Browserfreigabe abfragen. Die genaue Koordinate wird weder gespeichert noch versendet. Kalenderexporte lassen sich als `.ics` herunterladen oder als Terminvorlage in Google Kalender öffnen. Profil → Demo zurücksetzen startet den Rundgang neu.

## Designquellen

Die Interessenauswahl und die optionale Kontaktsuche greifen Muster aus den dokumentierten Abläufen von [TikTok](https://support.tiktok.com/de/using-tiktok/exploring-videos/how-tiktok-recommends-content), dem [TikTok-Freunde-Tab](https://support.tiktok.com/en/using-tiktok/exploring-videos/friends-tab/) und [Instagrams Funktionen zum Vernetzen](https://about.fb.com/news/2025/08/new-instagram-features-help-you-connect/) auf. Bildmaterial und Icon-Familie wurden für Sporty erstellt.
