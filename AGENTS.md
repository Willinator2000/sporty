# Sporty

Arbeitskopien auf Branches unter `ai/` dienen der lokalen Bearbeitung und Prüfung.
GitHub-Push und Sites-Veröffentlichung führt Codex aus dem Funktionscheckout aus.

## Änderungen veröffentlichen

Veröffentliche jede fertiggestellte und erfolgreich getestete Änderung an der Sporty-App direkt im selben Codex-Auftrag auf der bestehenden öffentlichen Seite. Das gilt auch für größere Designänderungen. Der Nutzer kann für einen einzelnen Auftrag ausdrücklich eine Vorschau vor der Veröffentlichung, eine separate Freigabe oder rein lokale Änderungen verlangen. Die installierte iPhone-Web-App lädt den veröffentlichten Stand von derselben Adresse.

1. Prüfe den Live-Stand und die Sichtbarkeit des bestehenden Sites-Projekts. `pilot/.openai/hosting.json` verweist auf die öffentliche App. `.openai/hosting.json` im Repository-Stamm gehört zur separaten privaten Vorschau.
2. Prüfe den zu veröffentlichenden Quellstand mit `npm run check` und `npm run test:pilot`. Baue den Worker mit `node pilot/scripts/build.mjs --sites`. Teste geänderte Bedienabläufe im integrierten Build.
3. Öffne den Quell-Checkout des öffentlichen Projekts über den Sites-Workflow. Übertrage den geprüften Stand und seine Migrationen aus `drizzle/`. Die Hosting-Konfiguration der öffentlichen Seite bleibt in ihrem eigenen Checkout. Speichere und veröffentliche eine Site-Version aus dem getesteten Build.
4. Prüfe auf der veröffentlichten Adresse den App-Einstieg und die vom Update betroffenen Funktionen. Gib den Live-Link zurück.

## Änderungen auf GitHub sichern

- Sichere jede fertiggestellte, lokal geprüfte Sporty-Änderung im selben Auftrag als aussagekräftigen Commit in `Willinator2000/sporty`. Nutze die für dieses Repository konfigurierte GitHub-Commit-Adresse und die tatsächlichen Commit-Daten. Erstelle keine leeren Commits.
- Pushe den Funktionsbranch `codex/sporty-functional` zu GitHub und prüfe den Workflow `Verify Sporty`. Aktualisiere einen passenden Pull Request gegen den Standardbranch `main` oder erstelle bei Bedarf einen neuen. Enthält der Funktionsbranch bereits größere Änderungen, führe kleine Änderungen für einen eigenständigen Merge bei Bedarf auf einem separaten, von `main` ausgehenden Branch.
- Kleine Änderungen nach erfolgreichen GitHub-Checks in `main` mergen. Bei größeren Designänderungen zuerst die Handy-Vorschau zeigen und die Freigabe für den GitHub-Merge abwarten. Die oben beschriebene Veröffentlichung auf Sites ist unabhängig vom GitHub-Merge.
- Bestätige im Abschluss, was auf GitHub angekommen ist, und verlinke den Pull Request, falls vorhanden.

## Zusammenarbeit mit anderen KI-Agenten

Gemini übernimmt vorrangig Web-Frontend und visuelle Iterationen. Claude prüft
Entwürfe und Code und liefert bei Bedarf eigene Korrekturen. Codex integriert,
testet und veröffentlicht nach den Regeln oben. Für Schreibaufträge an externe
Agenten getrennte Arbeitskopien aus dem aktuellen Commit verwenden. Der
[Ablauf mit Startbefehlen und erstem Auftrag](docs/ai-collaboration.md) beschreibt
die Übergabe, die Figma-Referenz und die Überprüfung der Änderungen.
