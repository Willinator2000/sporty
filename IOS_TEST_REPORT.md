# Sporty iOS Overhaul — Test- & Prüfbericht (`IOS_TEST_REPORT.md`)

**Arbeitskopie:** `/Users/willemanhuth/Documents/Codex/2026-11-28/ich-x20/work/ai-workspaces/ios-overhaul/gemini`
**Branch:** `ai/gemini-ios-overhaul` (Basis: `dfd57df`)
**Datum:** 12.12.2026
**Figma Design System:** [Sporty iOS — Native Design System (Seite `22:80`)](https://www.figma.com/design/tQ5WSt6mYFLZWakvC2Dsm6?node-id=22-80)

---

## 1. Automatisierte Builds & Checks

| Prüfung | Befehl | Ergebnis |
|---|---|---|
| Whitespace / Diff | `git diff --check` | **Bestanden** (0 Fehler) |
| Web TypeScript | `npm run check` (`tsc --noEmit`) | **Bestanden** (0 Fehler) |
| Pilot TypeScript | `./node_modules/.bin/tsc -p pilot/tsconfig.json --noEmit` | **Bestanden** (0 Fehler) |
| Pilot Test-Suite | `npm run test:pilot` | **71 / 71 bestanden** (inkl. Build-7 Guideline-1.2-Tests + neue Overhaul-Regressionstests) |
| Xcode Debug Build (Swift 6) | `xcodebuild -project ios/Sporty.xcodeproj -scheme Sporty -destination 'platform=iOS Simulator,id=289951CA-5F4E-417D-B82C-053DC545D965' -configuration Debug CODE_SIGNING_ALLOWED=NO build` | **BUILD SUCCEEDED** (0 Fehler, 0 Warnungen) |
| Xcode Release Build (Swift 6, iOS Device) | `xcodebuild -project ios/Sporty.xcodeproj -scheme Sporty -destination 'generic/platform=iOS' -configuration Release CODE_SIGNING_ALLOWED=NO build` | **BUILD SUCCEEDED** (0 Fehler, 0 Warnungen) |
| EAS `xcode` Parser-Check | `node` gegen `eas-cli`'s `xcode` PEG-Parser auf `ios/Sporty.xcodeproj/project.pbxproj` | **PARSE_OK** (`Target: Sporty`, `PRODUCT_BUNDLE_IDENTIFIER: "de.sporty-app.ios"`, `INFOPLIST_FILE: Sporty/Info.plist`) |
| Bundled JSON-Integrität (Swift) | Native Swift `JSONSerialization`-Prüfung aller 4 Dateien in `Sporty.app/` | **Bestanden** (`rankings.json` 16 KB, `tournaments.json` 9 KB, `trophies.json` 141 KB, `sport-groups.json` 7 KB) |

---

## 2. Geschützte Build- & Signierungs-Pipeline

Folgende Dateien aus Codex' funktionierender EAS/TestFlight-Pipeline blieben **vollständig unverändert**:
- `eas.json`
- `app.json`
- `.easignore`
- `ios/Podfile`
- `ios/Sporty/Sporty.entitlements`
- `ios/Sporty.xcodeproj/xcshareddata/xcschemes/Sporty.xcscheme`
- Alle bestehenden hexadezimalen Objekt-IDs (`A000...`), `TargetAttributes`, `ProvisioningStyle = Automatic`, `PRODUCT_BUNDLE_IDENTIFIER = "de.sporty-app.ios"` und `CFBundleVersion = 2`.

Neue Einträge in `ios/Sporty.xcodeproj/project.pbxproj` folgen strikt Codex' `A000000000000000000000..`-Konvention und wurden mit dem originalen `xcode`-NPM-Parser von `eas-cli` validiert.

---

## 3. Simulator-Prüfung & Visuelles Selbstaudit

**Gerät:** `iPhone 18 Pro` (iOS 26 Simulator, `289951CA-5F4E-417D-B82C-053DC545D965`), verbunden gegen die echte Produktions-API `https://sporty-app.de` sowie lokalen Demo-Modus für isolierte Nachrichten-/Vorschau-Tests.

### Geprüfte Aufnahmen (`/Users/willemanhuth/Documents/Codex/2026-11-28/ich-x20/outputs/sporty-ios-overhaul/`)

- `01-onboarding-dark.png` — Erststart-Onboarding ohne Login-Zwang (5 Sportwelten, optionaler Name, „Überspringen“).
- `02-feed-dark.png` & `12-feed-light.png` — Live-Feed aus `sporty-app.de` in Dunkel & Hell, fehlerfreie 4:5-Foto-Rahmung (UX-06/UX-07 behoben), einheitliche Liquid-Glass-Top-Bar (`+`, Nachrichten, Sicherheit), lesbare 5-Slot-Bottom-Bar.
- `03-feed-tennis-dark.png` — Tennis-Sportwelt mit Court-Grün, Sportwelt-Badge und Kontextstreifen.
- `04-sportswitcher-dark.png` — Zentrierter `Sportwelt wechseln`-Sheet mit iOS-26-Liquid-Glass-Hintergrund und Teamfarben-Button bei Fußball.
- `05-rounds-dark.png` — Runden-Tab mit sportartspezifischem CTA („Match planen“), Einladungslink & Direktzugang zur Karte.
- `06-discover-list-dark.png` — 210 live geladene Berliner Tennis-Sportstätten (`GET /api/venues`), zweistufige Karten-Buttons ohne Umbruch (UX-12 behoben), Inline-Suche oben ohne Bottom-Bar-Kollision.
- `07-discover-map-dark.png` & `13-discover-map-light.png` — Natives **Apple MapKit** (` Karten`) über Berlin mit Zoom-Clustering (`2`, `3`, `4`, `6`), grünen Sport-Pins und `210 Orte`-Overlay in Dunkel & Hell.
- `08-profile-dark.png` & `14-profile-light.png` — Instagram-inspiriertes Profil (`@sporty.gast`, 3 Zähler, Sport-Badges, `Profil bearbeiten | Profil teilen`, 3D-Vitrinen-Streifen, 3 Tabs) in Dunkel & Hell.
- `09-trophies-3d-dark.png` — Native **SceneKit PBR** 3D-Trophäenvitrine mit metallischen Reflexionen, 6 Material-Chips (`Poliertes Chrom` bis `Malachit`), persönlichen Meilensteinen und Katalog 2000–2026.
- `10-messages-dark.png` — Privater Direktnachrichten-Posteingang mit Datenschutz-Banner, Suche, Ungelesen-Punkt und rotem Runden-Badge.
- `11-safety-dark.png` — Sicherheit & Einstellungen (Gastzugang, Hell/Dunkel/System, Demo-Modus, Community-Regeln, Blockierte Nutzer, Sitzung zurücksetzen).
- `sporty-ios-walkthrough.mp4` — 38 s Walkthrough-Video (frameweise per Video-Analyse auf Übergänge, Laden, Layout-Sprünge und Überlagerungen geprüft).

### Gefundene & in Iteration 2 behobene Probleme

1. **Liquid Glass Kontrast (UX-16):** Durchscheinender Feed-Text hinter der unteren Navigationsleiste durch getönte Surface-Unterlegung gelöst.
2. **iOS 26 `.searchable`-Kollision (UX-17):** Doppelte Bottom-Pill auf `Entdecken` und `Nachrichten` durch Umstellung auf eine schlanke Inline-Suchleiste im Kopfbereich vollständig beseitigt.
3. **Guideline-1.2-Fehlerbehandlung:** Zwei `try? await api.reportPost(...)`-Aufrufe in `SportFeedView.swift` auf explizites `do/catch` mit ehrlicher Fehlermeldung umgestellt (keine Schein-Erfolgsmeldung bei Serverfehler) und `Kommentar ausblenden` im Kommentar-Menü ergänzt.
4. **Profil-Redundanz (UX-18):** Doppelten Trophäenvitrine-Button durch natives `ShareLink` („Profil teilen“) ersetzt.

---

## 4. Bekannte Grenzen & Hinweise für Codex

- **Simulator-Abdeckung:** Alle 14 Ansichten wurden auf `iPhone 18 Pro` (iOS 26, Dark & Light Mode) live gerendert und verifiziert. Physisches Gerät (Haptik, Kamera/Mediathek-Picker, Apple-Kalender-Speichern, Universal Links mit Live-AASA) sowie ältere iOS-18-Laufzeit wurden über Verfügbarkeitsprüfungen (`@available(iOS 26.0, *)` + Material-Fallbacks) und Release-Device-Kompilierung abgesichert, aber noch nicht auf Hardware getestet.
- **Test-Hooks:** Die 3 kleinen Vorschau-Hooks (`--preview-route`, `sporty.debug.discoverMode`, `sporty.debug.openTrophies`) sind strikt in `#if targetEnvironment(simulator)` gekapselt und werden in jedem Device-/TestFlight-/Release-Build vollständig auskompiliert.
- **Kein Commit / Push / Upload:** Alle Änderungen liegen ausschließlich lokal auf Branch `ai/gemini-ios-overhaul`.
