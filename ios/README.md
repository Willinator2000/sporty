# Sporty für iOS

Öffne `Sporty.xcodeproj` mit Xcode 16 oder neuer, wähle das Schema **Sporty** und ein iPhone mit iOS 18 oder neuer. Der Simulator-Build benötigt kein Signaturteam. GitHub Actions baut und startet die App auf einem iPhone-Simulator, wenn sich der iOS-Code ändert.

- **Runden** zeigt selbst organisierte Termine. Unter **Aktivität** stehen offene Anfragen und der aktuelle Teilnahmestatus.
- **Feed** lädt öffentliche Beiträge und öffnet verknüpfte Runden in der App.
- Gäste können Einladungslinks in der App einfügen. Gastgeber teilen die vorhandenen Web-Einladungslinks. Das URL-Schema `sporty://runde/<UUID>` öffnet direkt die native Detailansicht.
- In **Kurzbefehle → Sporty** öffnen **Rundenaktivität** und **Runde planen** die jeweilige Ansicht. Das Anlegen einer Runde erfolgt nach Bestätigung im Formular.

Die App nutzt die Sporty-Runden als Gast. Ihre Sitzung ist vom Safari-Gastzugang getrennt. Bestehende Anfragen aus Safari bleiben in der dortigen Sitzung. Der Feed in dieser Version dient zum Lesen und Öffnen von Runden.
