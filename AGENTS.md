# Sporty

## Änderungen veröffentlichen

Veröffentliche fertiggestellte Sporty-Änderungen aus Codex im selben Arbeitsauftrag auf der bestehenden öffentlichen Seite. Kleine Änderungen an Text, Verhalten oder einzelnen Komponenten gehen nach erfolgreichen Tests online. Zeige bei größeren Designänderungen zuerst eine Handy-Vorschau und veröffentliche nach der Freigabe. Beachte abweichende Vorgaben des aktuellen Auftrags.

1. Prüfe den Live-Stand und die Freigabe des bestehenden Sites-Projekts. `pilot/.openai/hosting.json` verweist auf die öffentliche App. `.openai/hosting.json` im Repository-Stamm gehört zur separaten privaten Vorschau.
2. Prüfe den freigegebenen Quellstand mit `npm run check` und `npm run test:pilot`. Baue den Worker mit `node pilot/scripts/build.mjs --sites`. Teste geänderte Bedienabläufe im integrierten Build.
3. Öffne den Quell-Checkout des öffentlichen Projekts über den Sites-Workflow. Übertrage den geprüften Stand und seine Migrationen aus `drizzle/`. Die Hosting-Konfiguration der öffentlichen Seite bleibt in ihrem eigenen Checkout. Speichere und veröffentliche eine Site-Version aus dem getesteten Build.
4. Prüfe auf der veröffentlichten Adresse den App-Einstieg und die vom Update betroffenen Funktionen. Gib den Live-Link zurück.

GitHub-Checks prüfen jede Änderung auf dem Funktionsbranch. Die Veröffentlichung auf Sites erfolgt über den Codex-Arbeitsablauf.
