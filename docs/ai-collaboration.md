# Mit Gemini und Codex an Sporty arbeiten

| Aufgabe | Zuständig | Ergebnis |
| --- | --- | --- |
| Figma, mobiles Web-UI, Animationen und Sportwelten | Gemini in Antigravity | Kleiner Frontend-Diff mit lokalen Browser-Checks bei 360 und 390 Pixeln, jeweils in Hell und Dunkel. |
| Integration, Tests, GitHub und Veröffentlichung | Codex | Geprüfter Commit, Pull Request und Live-Prüfung nach dem Projektablauf in `AGENTS.md`. |
| Backend, Supabase, Drizzle, Cloudflare, INWX und natives iOS | Codex | Integration im Funktionscheckout und gezielte Prüfung der betroffenen Systeme. |

## Gemini-Arbeitskopie

Im Funktionscheckout:

```bash
./scripts/prepare-ai-review.sh rounds-activity "$(pwd)/../ai-review/rounds-activity"
```

Der Befehl erzeugt aus dem aktuellen Commit eine lokale Kopie auf dem Branch
`ai/gemini-rounds-activity`. Die Kopie hat kein Push-Ziel. Lokale ungespeicherte
Dateien aus dem Funktionscheckout werden nicht übernommen.

Öffne den ausgegebenen Gemini-Ordner in Antigravity. Alternativ startet
`agy --sandbox --mode accept-edits` nach der CLI-Anmeldung in diesem Ordner.
Lege für jeden Auftrag die zu bearbeitenden Dateien und die zu prüfenden
Bedienabläufe fest.

## Übergabe und Integration

Gemini übergibt den Pfad zur Arbeitskopie, den Basis-Commit, die betroffenen
Dateien und die Ergebnisse der Browser-Checks. Bei sichtbaren Änderungen
gehört eine Handy-Ansicht dazu. Erwähne offene Darstellungs- oder
Bedienungsfehler und sonstige lokale Änderungen, damit Codex den richtigen
Diff übernehmen kann.

Codex gleicht den Diff mit dem Funktionsbranch ab und prüft das Verhalten im
integrierten Build. Nach `npm run check` und `npm run test:pilot` folgen
GitHub und das Live-Deployment gemäß `AGENTS.md`. Die native App in
`ios/Sporty` hat eigene SwiftUI-Views.

## Figma und Bewegungsdetails

Nutze die [gemeinsame Sporty-Datei](https://www.figma.com/design/tQ5WSt6mYFLZWakvC2Dsm6).
Verweise für jeden Auftrag auf den konkreten Frame und verwende die
bestehenden Sporty-Komponenten und CSS-Tokens.

Für Übergänge und Animationen kann Gemini einen kurzen Clip aus einer lokalen
Demo mit Testdaten auswerten. Halte Zeitmarke, beobachtetes Verhalten und die
gewünschte Änderung in der Übergabe fest.
