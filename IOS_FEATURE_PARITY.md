# Sporty — Feature Parity Matrix (`IOS_FEATURE_PARITY.md`)

Verbindliche Referenz: Web-App (`src/`, `pilot/src/`, `pilot/server/`, `shared/`) auf Commit `dfd57df`.

| Bereich | Funktion | Web | iOS bisher (`dfd57df`) | iOS Overhaul (`ai/gemini-ios-overhaul`) | API vorhanden | Getestet |
|---|---|---|---|---|---|---|
| **A. Onboarding & Konto** | Willkommen & Sportartenauswahl | Ja | Nein | Ja (`SportyOnboardingView`, überspringbar, ohne Login-Zwang) | Lokal + `/api/community/profile` | Simulator Dark (`01-onboarding-dark.png`) |
| **A. Onboarding & Konto** | Gastzugang ohne Zwangsanmeldung | Ja | Ja | Ja (sofort nutzbar ohne Cookies/Safari-Sitzung) | Ja (eigene Cookie-Session) | Simulator Live-API (`02-feed-dark.png`) |
| **A. Onboarding & Konto** | Apple- & Google-Anmeldung | Ja (wenn Provider aktiv) | Nein | Ja (`GET /api/account` + Link-Fallback + `POST /api/account/sign-out`) | Ja (`GET /api/account`, `POST /api/account/sign-out`) | Simulator (`11-safety-dark.png`) |
| **A. Onboarding & Konto** | Profil (Name, Handle, Stadt, Bio, Sportarten, Level) | Ja | Nur Name | Ja (`ProfileView` + `EditProfileSheet`, Name auf Server, Zusatzfelder lokal persistent) | Teilweise (siehe Backend-Gaps) | Simulator Dark & Light (`08`, `14`) |
| **A. Onboarding & Konto** | Standortfreigabe kontextbezogen | Ja | Nein | Ja (`SportyLocationManager` fragt erst bei Tipp auf Standort-Button in `Entdecken`) | Nativ (`CoreLocation`) | Build & `Info.plist` geprüft |
| **A. Onboarding & Konto** | Community-Regeln, Datenschutz, Sitzung zurücksetzen | Ja | Ja (Build 7) | Ja (`SafetyAndInfoView`, 71/71 Pilot-Tests inkl. Guideline-1.2-Regression) | Ja | Simulator (`11-safety-dark.png`) + Test |
| **A. Onboarding & Konto** | Transparenter Demo-Modus | Lokal-Modus | Nein | Ja (`Demo-Modus (nur lokal)` in Einstellungen, keine Prod-Mutationen) | Lokal isoliert | Simulator (`10-messages-dark.png`, `11-safety-dark.png`) |
| **B. Social Feed** | Gemeinsamer & sportartspezifischer Feed | Ja | Ja | Ja (Instagram-Layout, Auto-Hide-Header, Sportwelt-Banner, 5 Kernsportarten) | Ja (`GET /api/community/feed`) | Simulator Dark & Light (`02`, `03`, `12`) |
| **B. Social Feed** | Beiträge erstellen (Text, Frage, Foto JPEG) | Ja | Nein | Ja (`CreatePostSheet` mit `PhotosPicker` + JPEG-Skalierung `<= 1200 px / 450 KB`) | Ja (`POST /api/community/posts`) | Build & API-Vertrag geprüft |
| **B. Social Feed** | Videos im Feed | Nur lokale Vorschau | Nein | **Backend-Gap** (Server akzeptiert aktuell nur JPEG) | Nein | Dokumentiert |
| **B. Social Feed** | Likes + Double-Tap-Like mit Herzanimation | Ja (Klick) | Ja (ohne Double-Tap) | Ja (Double-Tap + Button + Haptik + Optimistic Update mit Rollback) | Ja (`PATCH /api/community/posts/:id/like`) | Build & Test geprüft |
| **B. Social Feed** | Öffentliche Kommentare lesen, schreiben, ausblenden, löschen | Ja | Ja | Ja (Avatare, Einzeilen-Composer, Swipe-to-Delete, Ausblenden, Melden mit Fehleranzeige) | Ja (`GET/POST/DELETE .../comments`) | Guideline-1.2-Test & Build geprüft |
| **B. Social Feed** | Beiträge speichern / Gespeichert-Tab | Ja (lokal) | Nein | Ja (animiertes Lesezeichen + Tab im Profil) | Lokal (siehe Backend-Gaps) | Simulator (`02`, `08`) |
| **B. Social Feed** | Eigene Beiträge löschen | Ja | Nein | Ja (`⋯`-Menü eigener Beiträge mit Bestätigung) | Ja (`DELETE /api/community/posts/:id`) | Build & API-Vertrag geprüft |
| **B. Social Feed** | Teilen & Medien-Lightbox mit Pinch-to-Zoom | Ja | Nur ShareLink | Ja (`ShareLink` + `MediaLightboxView` mit Pinch-to-Zoom & Double-Tap-Reset) | Ja | Build & Test geprüft |
| **B. Social Feed** | Nutzerprofile öffnen & Folgen | Ja | Nein | Ja (`PublicProfileView` mit Posts, Vitrine, Folgen, Nachricht, Blockieren) | Teilweise (`GET /api/community/profiles/:id`) | Build & API-Vertrag geprüft |
| **B. Social Feed** | Melden & Blockieren (Guideline 1.2) | Ja | Ja (Build 7) | Ja (sofortige Ausblendung + echte Server-Fehlerbehandlung ohne Schein-Erfolg) | Ja (`POST .../report`, `GET/POST /blocks`) | Pilot-Test 71/71 grün |
| **C. Nachrichten** | Posteingang & 1:1 Private Chats | Ja | Nein | Ja (`MessagesInboxView` + `DirectChatView` getrennt von öffentlichen Kommentaren, Suche, Ungelesen-Punkt) | Ja (`GET/POST /api/community/messages`) | Simulator (`10-messages-dark.png`) |
| **D. Runden** | Runde erstellen + Live-Sportstätten-Auswahl | Ja | Nur 48 statisch | Ja (Live `GET /api/venues`, 2.200+ Berliner Orte + Adressübernahme + Direktstart von Karte) | Ja (`POST /api/groups`, `GET /api/venues`) | Simulator (`05`, `06`) |
| **D. Runden** | Einladung teilen, Link kopieren, Deep Links | Ja | Ja | Ja (`ShareLink`, Kopieren-Feedback, `/r/:id` & `sporty://`) | Ja (`POST /api/community/rounds/:id/share`) | Build & Simulator geprüft |
| **D. Runden** | Platz anfragen, Statusanzeige, Rückzug | Ja | Ja | Ja (eindeutige Gast-/Gastgeber-Status-Badges) | Ja (`POST/PATCH /api/rounds/:id/requests`) | Build & API-Vertrag geprüft |
| **D. Runden** | Gastgeber: Zusagen, Ablehnen, Absagen, **Folgetermin** | Ja | Ohne Folgetermin | Ja (inkl. `ScheduleNextRoundSheet` via `POST /api/groups/:id/rounds`) | Ja (`POST /api/groups/:id/rounds`, `POST .../cancel`) | Build & Test geprüft |
| **D. Runden** | Kalenderintegration | Ja (`.ics`) | Nein | Ja (`CalendarEventEditorSheet` via nativem `EventKitUI`) | Nativ (`EventKit`) | Build & `Info.plist` geprüft |
| **D. Runden** | Runde bearbeiten | Nein | Nein | **Backend-Gap** (`PATCH /api/rounds/:id` existiert nicht) | Nein | Dokumentiert |
| **E. Entdecken** | Sportstätten, Vereine, Gyms (2.200+ Berlin + 7 Städte) | Ja | 48 statisch | Ja (Live `GET /api/venues` + 210 Tennisorte live verifiziert + Offline-Fallback) | Ja (`GET /api/venues`) | Simulator (`06-discover-list-dark.png`) |
| **E. Entdecken** | Turniere & Offizielle Bestenlisten | Ja (`shared/*.json`) | Nein | Ja (`tournaments.json` & `rankings.json` im App-Bundle + Datenstand je Quelle) | Eingebundene `shared/*.json` | Swift-JSON-Test & Build geprüft |
| **E. Entdecken** | Ausrüstung, Trainer, Gebrauchtmarkt & Sportkatalog | Ja | Nein | Ja (Sektionen `Markt` & `Sportarten` mit `sport-groups.json`) | Kuratiert + `shared/sport-groups.json` | Swift-JSON-Test & Build geprüft |
| **F. Karte** | Native Apple `MapKit`-Karte + Clustering | Leaflet (Web) | Nein | Ja (`SportyVenueMapView` mit Zoom-Clustering, Sport-Pins, `210 Orte`-Badge, Bottom Sheet, Route, 1-Tap „Runde planen“) | Ja (`GET /api/venues`) | Simulator Dark & Light (`07`, `13`, Video) |
| **G. Profil** | Instagram-Profil + Aktivitäten + Gespeichert | Ja | Nein | Ja (`ProfileView`: Header, Zähler, Sport-Level, `Profil bearbeiten \| Profil teilen`, 3D-Vitrinen-Streifen, 3 Tabs) | Teilweise lokal | Simulator Dark & Light (`08`, `14`) |
| **H. Trophäen** | Historischer Katalog 2000–2026 + Meilensteine + 3D PBR | Three.js PBR | Nein | Ja (`TrophyShowcaseView` + `Trophy3DStageView` in nativem **SceneKit PBR**, 6 Materialien: Chrom, Sterlingsilber, Gold, Bronze, Gebürstetes Metall, Malachit, 360°-Rotation + Pinch-Zoom, `trophies.json`) | `shared/trophies.json` + `/api/achievements` | Simulator (`09-trophies-3d-dark.png`) + Swift-JSON-Test |
| **I. Sportwelten** | 5 Sportwelten + 12 Fußball-/Basketball-Teamfarben | Ja | Nur Akzentfarbe | Ja (`SportWorldProfile` + `TeamTheme` + Sportwechsel im Zentrum der 5-Tab-Leiste) | Nativ + lokal persistent | Simulator (`03`, `04`, `05`, `06`, `07`, `08`) |

---

## Dokumentierte Backend-Gaps für Codex (optional für spätere Releases)

1. **Video-Upload im Feed**: `POST /api/community/posts` prüft in `pilot/server/community.js` (`readJpeg`) aktuell strikt auf `data:image/jpeg;base64,...` (`<= 450 KB`). Für native Feed-Videos wäre ein separater Medien-/R2-Upload-Endpunkt (z. B. `POST /api/community/media` mit Presigned URL oder MP4-Stream) nötig.
2. **Server-seitige Profilfelder & Social Graph**: `POST /api/community/profile` speichert aktuell nur `name`. Erweiterung um `username`, `bio`, `city`, `favoriteSports`, `sportLevels`, `savedPostIds` sowie Follow/Unfollow-Endpunkte (`POST/DELETE /api/community/follows/:profileId`) würde Profil-Synchronisierung über mehrere Geräte ermöglichen (derzeit sauber lokal persistent in `UserDefaults`).
3. **Runde nachträglich bearbeiten**: Aktuell unterstützt das Backend nur `POST /api/rounds/:id/cancel` und `POST /api/groups/:id/rounds` (Folgetermin). Ein `PATCH /api/rounds/:id`-Endpunkt würde In-Place-Bearbeitung von Treffpunkt/Uhrzeit erlauben.
4. **Native Apple/Google Sign-In Token-Exchange**: `GET /api/account` zeigt den Provider-Status bereits sauber an; sobald Apple/Google OAuth-Secrets in Produktion aktiv sind, kann die native App per `ASWebAuthenticationSession` direkt gegen `/api/account/:provider/start` authentifizieren.
