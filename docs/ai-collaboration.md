# Mit Gemini, Claude und Codex an Sporty arbeiten

| Aufgabe | Zuständig | Ergebnis |
| --- | --- | --- |
| Frontend und Bewegung | Gemini in Antigravity | Ein überprüfbarer Diff im eigenen Checkout, plus mobile Vorher-nachher-Ansicht. |
| Designkritik und gezielte Korrekturen | Claude Code | Erst unabhängige Rückmeldung. Korrekturen auf der eigenen Kopie des Kandidaten, mit einem zweiten Diff. |
| Integration, Tests und Veröffentlichung | Codex | Geprüfter Commit und Pull Request nach dem Projektablauf in `AGENTS.md`. |

## Getrennte Arbeitskopien

Im Funktionscheckout:

```bash
./scripts/prepare-ai-review.sh rounds-activity "$(pwd)/../ai-review/rounds-activity"
```

Der Befehl erzeugt je eine Kopie des aktuellen Commits mit einem eigenen Branch.
Lokale ungespeicherte Dateien, Produktions-Secrets und GitHub-Remotes werden
nicht übernommen. Beide Kopien sind für die jeweiligen Agenten schreibbar.
Die Arbeitskopien verwenden normale Agentenfreigaben. Der Ablauf verlangt keine
GitHub-App-Berechtigung für Gemini oder Claude und keinen Zugriff auf die
Live-Datenbank. Beide starten ohne Push-Ziel.

In der Gemini-Desktop-App ein Antigravity-Projekt mit der Gemini-Kopie als
Ordner öffnen und den Berechtigungsmodus Default wählen. Alternativ startet
`agy --sandbox --mode accept-edits` nach der CLI-Anmeldung in der Gemini-Kopie.
In der Claude-Kopie startet `claude --permission-mode acceptEdits` nach
der Anmeldung in Claude Code. Bei jedem Auftrag zuerst den beschreibbaren
Dateibereich festlegen.
Befehle, die veröffentlichen, extern hochladen oder außerhalb der Arbeitskopie
schreiben, gehören nicht zum Agentenauftrag.

## Erster Pilot für das Web-Frontend

**Gemini → Implementierung.** Überarbeite die mobile Rundenübersicht.
Mache offene Gastgeberanfragen und Rückmeldungen für Gäste direkt erfassbar.
Bearbeite nur `src/RoundsOverview.tsx` und `src/rounds-overview.css`. Erhalte die bestehende API und
die Trennung von Gastgeber- und Gaststatus. Zeige leere, wartende und
bestätigte Zustände. Prüfe bei 360 und 390 Pixeln, mit Tastatur und bei
reduzierter Bewegung. Gib einen Diff mit konkreten Änderungen zurück.

**Claude → Review und Korrekturen.** Prüfe zuerst die Hierarchie und den
Rückweg zur passenden Runde. Suche auch nach irreführenden Statusanzeigen,
unzugänglichen Bedienelementen und abgeschnittenen deutschen Labels.
Codex legt dir den geprüften Gemini-Kandidaten vor. Ändere konkrete Fehler nur
in deiner Kopie. Gib an, welche Korrekturen dein Diff enthält und wie sie
überprüft wurden.

**Codex → Integration.** Prüfe beide Diffs getrennt und übernimm geeignete
Änderungen in den Funktionsbranch. Nutze eine lokale Sitzung mit Testdaten für
die Rundenabläufe. Führe die Tests aus und zeige bei einer großen Designänderung
die Handy-Vorschau vor dem GitHub-Merge. Sites-Deployments folgen `AGENTS.md`.
Die iOS-App hat eigene SwiftUI-Views. Web-Patches gelten nicht automatisch für iOS.

## Figma und Videos

Lege eine private Sporty-Design-Datei in einem für Sporty geeigneten
Figma-Plan an. Für den Pilot reichen die Komponenten für Buttons, Navigation,
Rundenkarten und Status sowie der eine mobile Ablauf. Ein Community-Template
kann als Ausgangspunkt dienen, wenn seine Nutzungsbedingungen zum Projekt
passen. Nutze die bestehende Formensprache, die CSS-Tokens und für iOS die
nativen SwiftUI-Steuerelemente. Verweise im Auftrag auf den konkreten Figma-Frame.
Wenn ein Client Zugriff auf Figma benötigt, nutze den offiziellen Remote-MCP
unter `https://mcp.figma.com/mcp` und beschränke die Freigabe auf das benötigte
Projekt beziehungsweise die Datei.

Für Bewegungsfragen bekommt Gemini in der Gemini-App einen kurzen Clip
aus einer lokalen Demo ohne private Nachrichten oder echte Nutzerdaten.
Auftrag: Nenne Zeitmarke, beobachtete Reibung, Auswirkung und überprüfbare Änderung.
Bei schnellen Übergängen prüft Codex zusätzlich einzelne Frames.
Zeitmarken und Figma-Frame gehen anschließend als Kontext in den Schreibauftrag
in Antigravity.
