# Sporty für iOS

Öffne `Sporty.xcodeproj` mit Xcode 16 oder neuer (für iOS 26 Liquid Glass: Xcode 26+), wähle das Schema **Sporty** und ein iPhone mit iOS 18 oder neuer. Der Simulator-Build benötigt kein Signaturteam. Für TestFlight wähle unter **Signing & Capabilities** dein Apple-Developer-Team (`de.sporty-app.ios`). GitHub Actions baut und startet die App automatisch auf einem iPhone-Simulator, wenn sich der iOS-Code ändert.

- **Feed** lädt öffentliche Beiträge für alle fünf Kernsportarten (**Tennis**, **BJJ**, **Fußball**, **Laufen**, **Basketball**) mit nativen Gefällt-mir-Aktionen, öffentlichen Kommentaren (inkl. eigenem Löschen), Teilen und Direktöffnung geteilter Runden.
- **Runden** zeigt selbst organisierte Termine und eigene Platzanfragen mit Status-Badges. Beim Planen stehen Pflichtfelder oben, alle 48 geprüften Berliner Sportstätten sind per 1-Tap auswählbar und optionale Angaben bleiben eingeklappt.
- **Entdecken** durchsucht geprüfte Berliner Sportstätten nach Sportart und Zugang (Kostenlos, Verein, Buchbar) mit Apple-Karten-Route, Buchungslink und „Runde planen“-Vorausfüllung.
- **Universal Links & App-Links:** `Sporty.entitlements` aktiviert `applinks:sporty-app.de`. Sobald `SPORTY_APPLE_TEAM_ID` (10-stellige Team ID) im Hosting gesetzt ist, liefert `https://sporty-app.de/.well-known/apple-app-site-association` die Zuordnung für `/r/*`-Einladungslinks aus. Zusätzlich öffnet `sporty://runde/<UUID>` direkt die native Rundendetailseite.
- **Kurzbefehle → Sporty** öffnet **Rundenaktivität** oder **Runde planen** direkt in der App.

Die App nutzt die Sporty-Runden als Gast. Ihre Sitzung ist vom Safari-Gastzugang getrennt.

## EAS Build & TestFlight (Native SwiftUI ohne React Native)

Sporty nutzt EAS ausschließlich als Build- und Auslieferungs-Pipeline (`app.json`, `eas.json`, `ios/Podfile`, `.easignore`) — ohne Expo- oder React-Native-Runtime im App-Bundle.

1. Einmalig anmelden: `npx --yes eas-cli@latest login --browser`
2. Cloud-Simulator-Build testen (funktioniert sofort ohne Apple-Team):
   `npx --yes eas-cli@latest build --platform ios --profile simulator --no-wait`
3. Nach Bestätigung des Apple Developer Programms einmalig Signatur verknüpfen:
   `npx --yes eas-cli@latest credentials -p ios`
4. TestFlight-Build erzeugen und gezielt hochladen (`BUILD_ID` aus dem Build übernehmen):
   `npx --yes eas-cli@latest build --platform ios --profile testflight --no-wait`
   `npx --yes eas-cli@latest submit --platform ios --profile testflight --id <BUILD_ID>`
