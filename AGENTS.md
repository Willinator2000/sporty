# Sporty

## Änderungen veröffentlichen

Veröffentliche jede fertiggestellte und erfolgreich getestete Änderung an der Sporty-App direkt im selben Codex-Auftrag auf der bestehenden öffentlichen Seite. Das gilt auch für größere Designänderungen. Der Nutzer kann für einen einzelnen Auftrag ausdrücklich eine Vorschau vor der Veröffentlichung, eine separate Freigabe oder rein lokale Änderungen verlangen. Die installierte iPhone-Web-App lädt den veröffentlichten Stand von derselben Adresse.

1. Prüfe den Live-Stand und die Sichtbarkeit des bestehenden Sites-Projekts. `pilot/.openai/hosting.json` verweist auf die öffentliche App. `.openai/hosting.json` im Repository-Stamm gehört zur separaten privaten Vorschau.
2. Prüfe den zu veröffentlichenden Quellstand mit `npm run check` und `npm run test:pilot`. Baue den Worker mit `node pilot/scripts/build.mjs --sites`. Teste geänderte Bedienabläufe im integrierten Build.
3. Öffne den Quell-Checkout des öffentlichen Projekts über den Sites-Workflow. Übertrage den geprüften Stand und seine Migrationen aus `drizzle/`. Die Hosting-Konfiguration der öffentlichen Seite bleibt in ihrem eigenen Checkout. Speichere und veröffentliche eine Site-Version aus dem getesteten Build.
4. Prüfe auf der veröffentlichten Adresse den App-Einstieg und die vom Update betroffenen Funktionen. Gib den Live-Link zurück.

GitHub-Checks prüfen jede Änderung auf dem Funktionsbranch. Die Veröffentlichung auf Sites erfolgt über den Codex-Arbeitsablauf.
