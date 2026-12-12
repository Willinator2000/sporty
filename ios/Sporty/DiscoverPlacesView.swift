import CoreLocation
import MapKit
import SwiftUI

// MARK: - Contextual CoreLocation Manager (Requests Permission ONLY when User Taps "In meiner Nähe")

@Observable
@MainActor
final class SportyLocationManager: NSObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    var location: CLLocation?
    var authorizationStatus: CLAuthorizationStatus

    override init() {
        self.authorizationStatus = manager.authorizationStatus
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyHundredMeters
    }

    func requestNearbyLocation() {
        switch manager.authorizationStatus {
        case .notDetermined:
            manager.requestWhenInUseAuthorization()
        case .authorizedWhenInUse, .authorizedAlways:
            manager.requestLocation()
        default:
            break
        }
    }

    nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        let status = manager.authorizationStatus
        Task { @MainActor in
            self.authorizationStatus = status
            if status == .authorizedWhenInUse || status == .authorizedAlways {
                self.manager.requestLocation()
            }
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let latest = locations.last else { return }
        Task { @MainActor in
            self.location = latest
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        // Silently ignore transient location errors; Berlin center stays active.
    }
}

// MARK: - Full Discover Hub (Venues + Native MapKit + Tournaments + Rankings + Equipment/Coaches/Market + Sport Catalog)

struct DiscoverPlacesView: View {
    let api: SportyAPI
    @Binding var selectedSport: Sport?
    let onPlanRound: (SportVenue, Sport) -> Void

    private enum DiscoverSection: String, CaseIterable {
        case places = "Orte"
        case tournaments = "Turniere"
        case rankings = "Rankings"
        case market = "Markt"
        case catalog = "Sportarten"

        var icon: String {
            switch self {
            case .places: "map"
            case .tournaments: "flag.checkered"
            case .rankings: "trophy"
            case .market: "bag"
            case .catalog: "square.grid.2x2"
            }
        }
    }

    private enum PlacesMode: String, CaseIterable {
        case list = "Liste"
        case map = "Karte"
    }

    @State private var appState = SportyAppState.shared
    @State private var locationManager = SportyLocationManager()
    @State private var section: DiscoverSection = .places
    @State private var placesMode: PlacesMode = .list
    @State private var accessFilter: VenueAccess?
    @State private var query = ""
    @State private var rankings = SportySharedCatalog.rankings
    @State private var usingBundledRankings = false
    @State private var immersiveMap = false
    @State private var mapRegion = MKCoordinateRegion(
        center: CLLocationCoordinate2D(latitude: 52.52, longitude: 13.405),
        span: MKCoordinateSpan(latitudeDelta: 0.14, longitudeDelta: 0.18)
    )
    @State private var plannedVenue: SportVenue?
    @State private var plannedSport: Sport?
    @State private var expandedSelection: SportVenue?
    @State private var selectedCity = "Berlin"
    @State private var liveVenues: [SportVenue]?
    @State private var totalVenuesCount: Int?
    @State private var loadingVenues = false
    @State private var selectedMapVenue: SportVenue?

    private let cities = ["Berlin", "London", "Paris", "Barcelona", "New York", "São Paulo", "Tokyo"]
    private var accent: Color { appState.effectiveAccent }

    private var activeVenues: [SportVenue] {
        let base = liveVenues ?? SportVenueCatalog.venues(for: selectedSport, access: accessFilter, query: query)
        let filtered = base.filter { $0.matches(sport: selectedSport, access: accessFilter, query: query) }
        if let loc = locationManager.location {
            return filtered.sorted {
                ($0.distanceMeters(from: loc) ?? .greatestFiniteMagnitude) < ($1.distanceMeters(from: loc) ?? .greatestFiniteMagnitude)
            }
        }
        return filtered
    }

    var body: some View {
        VStack(spacing: 0) {
            // Clean 5-Section Horizontal Discover Switcher
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(DiscoverSection.allCases, id: \.self) { item in
                        let isSel = section == item
                        Button {
                            SportyHaptics.selection()
                            withAnimation(.snappy(duration: 0.2)) { section = item }
                        } label: {
                            Label(item.rawValue, systemImage: item.icon)
                                .font(.subheadline.weight(.semibold))
                                .padding(.horizontal, 13)
                                .padding(.vertical, 8)
                        }
                        .buttonStyle(.plain)
                        .sportyGlassPill(selected: isSel, tint: accent)
                    }
                }
                .padding(.horizontal, SportySpacing.lg)
                .padding(.vertical, 8)
            }

            // Sleek inline search bar (kept at top so it never collides with iOS 26's bottom Liquid Glass tab bar)
            HStack(spacing: 8) {
                Image(systemName: "magnifyingglass")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                TextField(searchPrompt, text: $query)
                    .textFieldStyle(.plain)
                    .font(.subheadline)
                    .autocorrectionDisabled()
                if !query.isEmpty {
                    Button {
                        query = ""
                    } label: {
                        Image(systemName: "xmark.circle.fill")
                            .foregroundStyle(.secondary)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Suche leeren")
                }
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 9)
            .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).strokeBorder(SportyTheme.hairline, lineWidth: 0.7))
            .padding(.horizontal, SportySpacing.lg)
            .padding(.bottom, 6)

            switch section {
            case .places:
                placesView
            case .tournaments:
                tournamentsView
            case .rankings:
                rankingsView
            case .market:
                marketAndCoachesView
            case .catalog:
                sportCatalogView
            }
        }
        .background(SportyTheme.background)
        .navigationTitle("Entdecken")
        .navigationBarTitleDisplayMode(.inline)
        .onChange(of: section) { query = "" }
        .task(id: section) {
            if section == .rankings { await refreshRankings() }
        }
        .task(id: "\(selectedCity)-\(selectedSport?.rawValue ?? "all")-\(accessFilter?.rawValue ?? "all")") {
            await loadLiveVenues()
        }
        .sheet(item: $selectedMapVenue) { venue in
            VenueDetailSheet(
                venue: venue,
                preferredSport: selectedSport,
                userLocation: locationManager.location,
                accent: accent,
                onPlanRound: { v, sp in
                    selectedMapVenue = nil
                    onPlanRound(v, sp)
                }
            )
            .presentationDetents([.medium, .large])
            .presentationDragIndicator(.visible)
        }
        #if targetEnvironment(simulator)
        .onAppear {
            if UserDefaults.standard.string(forKey: "sporty.debug.discoverMode") == "fullmap" {
                placesMode = .map
                immersiveMap = true
            } else if UserDefaults.standard.string(forKey: "sporty.debug.discoverMode") == "map" {
                section = .places
                placesMode = .map
            } else if UserDefaults.standard.string(forKey: "sporty.debug.discoverMode") == "tournaments" {
                section = .tournaments
            } else if UserDefaults.standard.string(forKey: "sporty.debug.discoverMode") == "rankings" {
                section = .rankings
            }
        }
        #endif
    }

    private var searchPrompt: String {
        switch section {
        case .places: "Verein, Platz, Bezirk oder Adresse"
        case .tournaments: "Turnier oder Ort suchen"
        case .rankings: "Athlet, Club oder Liga suchen"
        case .market: "Ausrüstung, Trainer oder Anzeige"
        case .catalog: "Sportart suchen (z. B. Padel, Boxen)"
        }
    }

    // MARK: - 1. Places + Native Apple MapKit

    private var placesView: some View {
        VStack(spacing: 0) {
            // Controls Bar: List/Map Toggle + City Menu + Nearby GPS
            HStack(spacing: 8) {
                Picker("Ansicht", selection: $placesMode) {
                    ForEach(PlacesMode.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)
                .frame(maxWidth: 180)

                Spacer()

                Menu {
                    ForEach(cities, id: \.self) { city in
                        Button {
                            selectedCity = city
                        } label: {
                            HStack {
                                Text(city)
                                if selectedCity == city { Image(systemName: "checkmark") }
                            }
                        }
                    }
                } label: {
                    Label(selectedCity, systemImage: "globe.europe.africa")
                        .font(.caption.weight(.semibold))
                        .padding(.horizontal, 10)
                        .padding(.vertical, 7)
                        .foregroundStyle(.primary)
                        .background(SportyTheme.surface, in: .capsule)
                }

                Button {
                    SportyHaptics.impact(.light)
                    locationManager.requestNearbyLocation()
                } label: {
                    Image(systemName: locationManager.location == nil ? "location" : "location.fill")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(locationManager.location == nil ? .primary : accent)
                        .frame(width: 36, height: 36)
                        .background(SportyTheme.surface, in: Circle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Standort für Entfernungen verwenden")
            }
            .padding(.horizontal, SportySpacing.lg)
            .padding(.bottom, 8)

            // Access Filter Strip (Edge-to-Edge)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    accessChip(title: "Alle Zugänge", value: nil)
                    ForEach(VenueAccess.allCases) { access in
                        accessChip(title: access.title, value: access)
                    }
                }
                .padding(.horizontal, SportySpacing.lg)
                .padding(.bottom, 8)
            }

            if placesMode == .map {
                SportyVenueMapView(
                    venues: activeVenues, region: $mapRegion,
                    selectedSport: selectedSport,
                    userLocation: locationManager.location,
                    accent: accent,
                    onSelectVenue: { venue in
                        SportyHaptics.selection()
                        selectedMapVenue = venue
                    }
                )
                .overlay(alignment: .bottomTrailing) {
                    Button { immersiveMap = true } label: {
                        Image(systemName: "arrow.up.left.and.arrow.down.right")
                            .frame(width: 48, height: 48).sportyGlassCircle()
                    }
                    .accessibilityLabel("Karte vergrößern")
                    .padding()
                }
                .fullScreenCover(isPresented: $immersiveMap, onDismiss: {
                    if let plannedVenue, let plannedSport { onPlanRound(plannedVenue, plannedSport) }
                    plannedVenue = nil
                    plannedSport = nil
                }) {
                    SportyVenueMapView(venues: activeVenues, region: $mapRegion, expanded: true, selectedSport: selectedSport,
                                       userLocation: locationManager.location, accent: accent,
                                       onSelectVenue: { expandedSelection = $0 })
                        .overlay(alignment: .topLeading) {
                            Button { immersiveMap = false } label: {
                                Image(systemName: "xmark").frame(width: 44, height: 44).sportyGlassCircle()
                            }
                            .accessibilityLabel("Zurück zu Entdecken")
                            .padding()
                        }
                        .sheet(item: $expandedSelection) { venue in
                            VenueDetailSheet(venue: venue, preferredSport: selectedSport,
                                             userLocation: locationManager.location, accent: accent) { v, sp in
                                expandedSelection = nil
                                plannedVenue = v
                                plannedSport = sp
                                immersiveMap = false
                            }
                            .presentationDetents([.medium, .large])
                            .presentationDragIndicator(.visible)
                        }
                }
            } else {
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 12) {
                        HStack {
                            let count = totalVenuesCount ?? activeVenues.count
                            Text("\(count) Orte · \(selectedCity)")
                                .font(.footnote.weight(.semibold))
                                .foregroundStyle(.secondary)
                            if loadingVenues {
                                ProgressView().controlSize(.mini)
                            }
                            Spacer()
                            Text("OpenStreetMap + Sporty")
                                .font(.caption2)
                                .foregroundStyle(.secondary)
                        }
                        .padding(.horizontal, SportySpacing.lg)

                        if activeVenues.isEmpty {
                            ContentUnavailableView {
                                Label("Keine Sportstätten gefunden", systemImage: "mappin.slash")
                            } description: {
                                Text("Passe Sportart, Zugang, Stadt oder Suchbegriff an.")
                            } actions: {
                                Button("Filter zurücksetzen") {
                                    SportyHaptics.selection()
                                    accessFilter = nil
                                    query = ""
                                    selectedCity = "Berlin"
                                }
                                .buttonStyle(.borderedProminent)
                                .tint(accent)
                            }
                            .padding(.top, 32)
                        } else {
                            ForEach(activeVenues.prefix(80)) { venue in
                                Button { selectedMapVenue = venue } label: {
                                    HStack(spacing: 12) {
                                        let sport = selectedSport ?? venue.sports.first
                                        Image(systemName: sport?.symbolName ?? "mappin")
                                            .font(.title3).foregroundStyle(sport?.tintColor ?? accent)
                                            .frame(width: 42, height: 42)
                                            .background((sport?.tintColor ?? accent).opacity(0.1), in: Circle())
                                        VStack(alignment: .leading, spacing: 4) {
                                            Text(venue.name).font(.headline).multilineTextAlignment(.leading)
                                            Text(venue.address).font(.subheadline).foregroundStyle(.secondary)
                                                .multilineTextAlignment(.leading)
                                        }
                                        Spacer()
                                        Image(systemName: "chevron.right").font(.caption).foregroundStyle(.secondary)
                                    }
                                    .padding(.vertical, 8)
                                    .contentShape(Rectangle())
                                }
                                .buttonStyle(.plain)
                                .padding(.horizontal, SportySpacing.lg)
                            }
                        }

                    }
                    .padding(.top, 4)
                }
                .refreshable { await loadLiveVenues() }
            }
        }
    }

    private func accessChip(title: String, value: VenueAccess?) -> some View {
        let isSelected = accessFilter == value
        return Button {
            SportyHaptics.selection()
            accessFilter = value
        } label: {
            Text(title)
                .font(.caption.weight(.semibold))
                .padding(.horizontal, 12)
                .padding(.vertical, 7)
                .foregroundStyle(isSelected ? .white : .secondary)
                .background(isSelected ? accent : SportyTheme.surface, in: .capsule)
        }
        .buttonStyle(.plain)
    }

    // MARK: - 2. Tournaments (shared/tournaments.json)

    private var tournamentsView: some View {
        let items = SportySharedCatalog.tournaments.filter { item in
            let sportMatch = selectedSport == nil || item.sport == selectedSport?.rawValue
            let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
            let queryMatch = q.isEmpty || item.title.localizedCaseInsensitiveContains(q) || item.location.localizedCaseInsensitiveContains(q)
            return sportMatch && queryMatch
        }

        return ScrollView {
            LazyVStack(alignment: .leading, spacing: 12) {
                Text("Datenstand je Quelle · Europa/Berlin")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, SportySpacing.lg)

                if items.isEmpty {
                    ContentUnavailableView("Keine Turniere gefunden", systemImage: "flag.checkered")
                        .padding(.top, 40)
                } else {
                    ForEach(items) { item in
                        let sTint = Sport(rawValue: item.sport)?.tintColor ?? accent
                        let st = item.computedStatus
                        VStack(alignment: .leading, spacing: 8) {
                            HStack {
                                Text(item.statusLabel)
                                    .font(.caption2.weight(.bold))
                                    .foregroundStyle(st == "live" ? SportyTheme.confirmed : st == "upcoming" ? sTint : .secondary)
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 4)
                                    .background((st == "live" ? SportyTheme.confirmed : st == "upcoming" ? sTint : Color.secondary).opacity(0.14), in: .capsule)

                                Text(Sport.displayName(for: item.sport))
                                    .font(.caption.weight(.semibold))
                                    .foregroundStyle(.secondary)
                                Spacer()
                                Text("\(item.startDate) – \(item.endDate)")
                                    .font(.caption2.monospacedDigit())
                                    .foregroundStyle(.secondary)
                            }
                            Text(item.title)
                                .font(.headline)
                            Text(item.subtitle)
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                            Label(item.location, systemImage: "mappin.and.ellipse")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                            if let url = item.url {
                                Link(destination: url) {
                                    Label("Offizielle Seite · \(item.source)", systemImage: "arrow.up.right.square")
                                        .font(.caption.weight(.semibold))
                                        .foregroundStyle(sTint)
                                }
                                .padding(.top, 2)
                            }
                        }
                        .padding(14)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: SportyRadius.lg, style: .continuous))
                        .padding(.horizontal, SportySpacing.lg)
                    }
                }
            }
            .padding(.top, 6)
        }
    }

    // MARK: - 3. Official Rankings (shared/rankings.json)

    private func refreshRankings() async {
        do {
            let document = try await api.rankings()
            guard document.schemaVersion == 1, !document.sports.isEmpty else {
                usingBundledRankings = true
                return
            }
            rankings = document.sports
            usingBundledRankings = false
        } catch {
            if !Task.isCancelled { usingBundledRankings = true }
        }
    }

    private var rankingsView: some View {
        let targetSports: [Sport] = selectedSport.map { [$0] } ?? Sport.allCases
        let boards: [(Sport, RankingBoard)] = targetSports.flatMap { sp in
            (rankings[sp.rawValue] ?? []).filter {
                query.isEmpty || !$0.ranks(matching: query).isEmpty ||
                    ($0.entries.isEmpty && $0.label.localizedStandardContains(query))
            }.map { (sp, $0) }
        }

        return ScrollView {
            LazyVStack(alignment: .leading, spacing: 14) {
                if boards.isEmpty {
                    ContentUnavailableView(query.isEmpty ? "Keine Rangliste verfügbar" : "Keine Treffer",
                                           systemImage: "list.number",
                                           description: Text(query.isEmpty ? "Ziehe nach unten, um neu zu laden." : "Suche nach einem Namen, Verein oder Wettbewerb."))
                }
                Text(usingBundledRankings ? "Offline-Stand aus der App" : "Verbände und Ligen")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, SportySpacing.lg)

                ForEach(boards, id: \.1.id) { sp, board in
                    VStack(alignment: .leading, spacing: 10) {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text("\(sp.shortTitle) · \(board.label)")
                                    .font(.headline)
                                Text(board.category)
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                            Spacer()
                            if let url = board.url {
                                Link(destination: url) {
                                    Image(systemName: "arrow.up.right.square")
                                        .foregroundStyle(sp.tintColor)
                                }
                            }
                        }

                        let ranks = board.ranks(matching: query)
                        if board.entries.isEmpty, let url = board.url {
                            Link("Rangliste beim Verband ansehen", destination: url)
                        }
                        ForEach(ranks, id: \.self) { idx in
                            let row = board.entries[idx]
                            HStack(spacing: 10) {
                                Text("\(idx + 1)")
                                    .font(.caption.weight(.bold).monospacedDigit())
                                    .foregroundStyle(idx < 3 ? .primary : .secondary)
                                    .frame(width: 22, alignment: .trailing)
                                VStack(alignment: .leading, spacing: 1) {
                                    Text(row.name)
                                        .font(.subheadline.weight(.medium))
                                    if let club = row.club, !club.isEmpty {
                                        Text(club)
                                            .font(.caption2)
                                            .foregroundStyle(.secondary)
                                    }
                                }
                                Spacer()
                                if let pts = row.points {
                                    Text(pts, format: .number.precision(.fractionLength(0...2)))
                                        .font(.subheadline.weight(.semibold).monospacedDigit())
                                        .foregroundStyle(.primary)
                                }
                            }
                            if idx != ranks.last {
                                Divider().overlay(SportyTheme.hairline)
                            }
                        }

                        Text(board.sourceLabel)
                            .font(.caption2)
                            .foregroundStyle(.secondary)
                    }
                    .padding(14)
                    .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: SportyRadius.lg, style: .continuous))
                    .padding(.horizontal, SportySpacing.lg)
                }

            }
            .padding(.top, 6)
        }
        .refreshable { await refreshRankings() }
    }

    // MARK: - 4. Equipment, Coaches & Secondhand Market

    private var marketAndCoachesView: some View {
        let eq = SportySharedCatalog.equipment.filter { selectedSport == nil || $0.sport == selectedSport }
        let coaches = SportySharedCatalog.coaches.filter { selectedSport == nil || $0.sport == selectedSport }
        let market = SportySharedCatalog.marketplace.filter { selectedSport == nil || $0.sport == selectedSport }

        return ScrollView {
            LazyVStack(alignment: .leading, spacing: 18) {
                // Coaches
                VStack(alignment: .leading, spacing: 10) {
                    Text("Trainer & Coaching · Berlin")
                        .font(.headline)
                        .padding(.horizontal, SportySpacing.lg)

                    ForEach(coaches) { coach in
                        HStack(spacing: 12) {
                            SportyAvatarView(name: coach.name, tint: coach.sport.tintColor, size: 44)
                            VStack(alignment: .leading, spacing: 3) {
                                Text(coach.name).font(.subheadline.weight(.semibold))
                                Text(coach.specialty).font(.caption).foregroundStyle(.secondary)
                                Text("\(coach.district) · \(coach.format)").font(.caption2).foregroundStyle(coach.sport.tintColor)
                            }
                            Spacer()
                        }
                        .padding(12)
                        .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: SportyRadius.md, style: .continuous))
                        .padding(.horizontal, SportySpacing.lg)
                    }
                }

                // Equipment
                VStack(alignment: .leading, spacing: 10) {
                    Text("Ausrüstung & Empfehlungen")
                        .font(.headline)
                        .padding(.horizontal, SportySpacing.lg)

                    ForEach(eq) { item in
                        HStack(spacing: 12) {
                            Image(systemName: item.symbol)
                                .font(.title3)
                                .foregroundStyle(item.sport.tintColor)
                                .frame(width: 44, height: 44)
                                .background(item.sport.tintColor.opacity(0.14), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                            VStack(alignment: .leading, spacing: 2) {
                                Text(item.name).font(.subheadline.weight(.semibold))
                                Text(item.description).font(.caption).foregroundStyle(.secondary).lineLimit(2)
                                Text("\(item.category) · \(item.vendor)").font(.caption2).foregroundStyle(.secondary)
                            }
                            Spacer()
                            Link(destination: item.href) {
                                Image(systemName: "arrow.up.right.square")
                                    .font(.headline)
                                    .foregroundStyle(item.sport.tintColor)
                                    .frame(width: 36, height: 36)
                            }
                        }
                        .padding(12)
                        .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: SportyRadius.md, style: .continuous))
                        .padding(.horizontal, SportySpacing.lg)
                    }
                }

                // Secondhand Market
                VStack(alignment: .leading, spacing: 10) {
                    Text("Community-Gebrauchtmarkt · Berlin")
                        .font(.headline)
                        .padding(.horizontal, SportySpacing.lg)

                    ForEach(market) { listing in
                        HStack(spacing: 12) {
                            VStack(alignment: .leading, spacing: 3) {
                                Text(listing.title).font(.subheadline.weight(.semibold))
                                Text("\(listing.sport.shortTitle) · \(listing.condition) · \(listing.district) · von \(listing.seller)")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                            Spacer()
                            Text("\(listing.priceEuro) €")
                                .font(.subheadline.weight(.bold).monospacedDigit())
                                .foregroundStyle(listing.sport.tintColor)
                        }
                        .padding(12)
                        .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: SportyRadius.md, style: .continuous))
                        .padding(.horizontal, SportySpacing.lg)
                    }
                }

            }
            .padding(.top, 8)
        }
    }

    // MARK: - 5. Complete Sport Catalog (shared/sport-groups.json)

    private var sportCatalogView: some View {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
        let entries = SportySharedCatalog.sportCatalog.filter { entry in
            q.isEmpty || entry.label.localizedCaseInsensitiveContains(q) || entry.aliases.localizedCaseInsensitiveContains(q) || entry.group.localizedCaseInsensitiveContains(q)
        }
        let grouped = Dictionary(grouping: entries, by: \.group)

        return List {
            ForEach(grouped.keys.sorted(), id: \.self) { groupName in
                Section(groupName) {
                    ForEach(grouped[groupName] ?? []) { entry in
                        HStack {
                            Text(entry.label)
                                .font(.subheadline.weight(.medium))
                            Spacer()
                            if let core = Sport(rawValue: entry.id) {
                                Button("Öffnen") {
                                    SportyHaptics.selection()
                                    selectedSport = core
                                    section = .places
                                }
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(core.tintColor)
                            } else {
                                Text("Katalog")
                                    .font(.caption2)
                                    .foregroundStyle(.secondary)
                            }
                        }
                    }
                }
            }
        }
        .listStyle(.insetGrouped)
    }

    private func loadLiveVenues() async {
        loadingVenues = true
        defer { loadingVenues = false }
        do {
            let result = try await api.venues(
                city: selectedCity,
                sport: selectedSport,
                access: accessFilter,
                query: query,
                limit: 350
            )
            guard !Task.isCancelled else { return }
            liveVenues = result.venues
            totalVenuesCount = result.total
        } catch {
            if selectedCity == "Berlin" {
                liveVenues = nil
                totalVenuesCount = nil
            } else {
                liveVenues = []
                totalVenuesCount = 0
            }
        }
    }
}

// MARK: - Fixed Venue Card (2-Tier Hierarchy — ZERO 3-Button Wrapping Bugs! Fixes UX-12)

private struct VenueCard: View {
    let venue: SportVenue
    let preferredSport: Sport?
    let userLocation: CLLocation?
    let accent: Color
    let onPlanRound: (SportVenue, Sport) -> Void

    private var primarySport: Sport {
        if let preferredSport, venue.sports.contains(preferredSport) { return preferredSport }
        return venue.sports.first ?? .tennis
    }

    private var badgeColor: Color {
        switch venue.access {
        case .free: SportyTheme.confirmed
        case .club: Color(sportyHex: "#4C6BF0")
        case .bookable: SportyTheme.pending
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 8) {
                Label(venue.access.title, systemImage: venue.access == .free ? "leaf.fill" : venue.access == .club ? "person.3.fill" : "calendar")
                    .font(.caption2.weight(.bold))
                    .foregroundStyle(badgeColor)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(badgeColor.opacity(0.14), in: .capsule)

                Text(venue.district)
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)

                if let dist = venue.formattedDistance(from: userLocation) {
                    Text("· \(dist)")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(accent)
                }

                Spacer()

                if venue.courtCount > 1 {
                    Text("\(venue.courtCount) Plätze")
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(.secondary)
                }
                Image(systemName: primarySport.symbolName)
                    .font(.subheadline)
                    .foregroundStyle(primarySport.tintColor)
            }

            VStack(alignment: .leading, spacing: 3) {
                Text(venue.name)
                    .font(.headline)
                    .foregroundStyle(.primary)
                Text(venue.address)
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .lineLimit(2)
            }

            if !venue.description.isEmpty {
                Text(venue.description)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .lineLimit(2)
            }

            // Tier 1: Full-width primary action (never wraps into circles!)
            SportyPrimaryButton(
                title: primarySport.worldProfile.roundVerb,
                systemImage: "calendar.badge.plus",
                tint: primarySport.tintColor
            ) {
                onPlanRound(venue, primarySport)
            }

            // Tier 2: Crisp single-line secondary row (Route + optional Booking)
            if venue.appleMapsURL != nil || venue.bookingURL != nil {
                HStack(spacing: 8) {
                    if let mapsURL = venue.appleMapsURL {
                        Link(destination: mapsURL) {
                            Label("Route", systemImage: "map")
                                .font(.subheadline.weight(.semibold))
                                .lineLimit(1)
                                .frame(maxWidth: .infinity)
                                .frame(minHeight: 40)
                                .foregroundStyle(.primary)
                                .background(SportyTheme.surfaceElevated, in: Capsule())
                        }
                    }
                    if let bookingURL = venue.bookingURL {
                        Link(destination: bookingURL) {
                            Label(venue.bookingLabel ?? "Buchen", systemImage: "arrow.up.right.square")
                                .font(.subheadline.weight(.semibold))
                                .lineLimit(1)
                                .minimumScaleFactor(0.85)
                                .frame(maxWidth: .infinity)
                                .frame(minHeight: 40)
                                .foregroundStyle(primarySport.tintColor)
                                .background(primarySport.tintColor.opacity(0.14), in: Capsule())
                        }
                    }
                }
            }
        }
        .padding(14)
        .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: SportyRadius.lg, style: .continuous))
    }
}

// MARK: - Native Apple MapKit View with Zoom-Based Smart Clustering & Calm Pin Selection

private struct VenueClusterAnnotation: Identifiable {
    let id: String
    let coordinate: CLLocationCoordinate2D
    let venues: [SportVenue]
    var single: SportVenue? { venues.count == 1 ? venues.first : nil }
}

private struct SportyVenueMapView: View {
    let venues: [SportVenue]
    @Binding var region: MKCoordinateRegion
    var expanded = false
    let selectedSport: Sport?
    let userLocation: CLLocation?
    let accent: Color
    let onSelectVenue: (SportVenue) -> Void

    @State private var position: MapCameraPosition = .region(
        MKCoordinateRegion(
            center: CLLocationCoordinate2D(latitude: 52.52, longitude: 13.405),
            span: MKCoordinateSpan(latitudeDelta: 0.14, longitudeDelta: 0.18)
        )
    )
    @State private var currentSpanLat: Double = 0.14

    private var clusters: [VenueClusterAnnotation] {
        // Zoom-based pan-invariant grid clustering: disaggregates cleanly when zoomed in (span < 0.025)
        let cellDegrees: Double? = currentSpanLat < 0.025 ? nil : currentSpanLat < 0.06 ? 0.009 : currentSpanLat < 0.14 ? 0.018 : 0.032
        guard let step = cellDegrees else {
            return venues.filter {
                abs($0.latitude - region.center.latitude) <= region.span.latitudeDelta &&
                abs($0.longitude - region.center.longitude) <= region.span.longitudeDelta
            }.map {
                VenueClusterAnnotation(id: $0.id, coordinate: $0.coordinate, venues: [$0])
            }
        }
        var buckets: [String: [SportVenue]] = [:]
        for venue in venues {
            let row = Int(floor(venue.latitude / step))
            let col = Int(floor(venue.longitude / step))
            buckets["\(row):\(col)", default: []].append(venue)
        }
        return buckets.map { key, group in
            let lat = group.reduce(0.0) { $0 + $1.latitude } / Double(group.count)
            let lon = group.reduce(0.0) { $0 + $1.longitude } / Double(group.count)
            return VenueClusterAnnotation(
                id: group.count == 1 ? group[0].id : "cluster-\(key)-\(group.count)",
                coordinate: CLLocationCoordinate2D(latitude: lat, longitude: lon),
                venues: group
            )
        }
    }

    var body: some View {
        ZStack(alignment: .topTrailing) {
            Map(position: $position) {
                UserAnnotation()
                ForEach(clusters) { item in
                    Annotation("", coordinate: item.coordinate, anchor: .center) {
                        if let single = item.single {
                            let pinSport = selectedSport ?? single.sports.first ?? .tennis
                            Button {
                                onSelectVenue(single)
                            } label: {
                                Image(systemName: pinSport.symbolName)
                                    .font(.system(size: 13, weight: .bold))
                                    .foregroundStyle(.white)
                                    .frame(width: 34, height: 34)
                                    .background(pinSport.tintColor, in: Circle())
                                    .overlay(Circle().strokeBorder(.white, lineWidth: 2))
                                    .shadow(color: .black.opacity(0.28), radius: 4, y: 2)
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("\(single.name), \(single.district)")
                        } else {
                            Button {
                                SportyHaptics.impact(.light)
                                let nextSpan = MKCoordinateSpan(
                                    latitudeDelta: max(0.012, currentSpanLat * 0.42),
                                    longitudeDelta: max(0.015, currentSpanLat * 0.5)
                                )
                                withAnimation(.easeInOut(duration: 0.35)) {
                                    position = .region(MKCoordinateRegion(center: item.coordinate, span: nextSpan))
                                }
                            } label: {
                                Text("\(item.venues.count)")
                                    .font(.caption.weight(.bold).monospacedDigit())
                                    .foregroundStyle(.white)
                                    .frame(width: 38, height: 38)
                                    .background(accent, in: Circle())
                                    .overlay(Circle().strokeBorder(.white.opacity(0.9), lineWidth: 2))
                                    .shadow(color: .black.opacity(0.3), radius: 5, y: 2)
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("\(item.venues.count) Sportstätten vergrößern")
                        }
                    }
                }
            }
            .mapStyle(.standard(elevation: .realistic))
            .onMapCameraChange(frequency: .onEnd) { context in
                region = context.region
                currentSpanLat = context.region.span.latitudeDelta
            }
            .onAppear { position = .region(region) }
            .clipShape(RoundedRectangle(cornerRadius: expanded ? 0 : SportyRadius.xl, style: .continuous))
            .padding(.horizontal, expanded ? 0 : SportySpacing.lg)

            // Floating Map Counter Pill
            Text("\(venues.count) Orte")
                .font(.caption.weight(.bold))
                .padding(.horizontal, 12)
                .padding(.vertical, 6)
                .sportyGlassPill(selected: false)
                .padding(.trailing, 28)
                .padding(.top, 12)
        }
    }
}

// MARK: - Interactive Venue Detail Bottom Sheet (Map Tap)

private struct VenueDetailSheet: View {
    let venue: SportVenue
    let preferredSport: Sport?
    let userLocation: CLLocation?
    let accent: Color
    let onPlanRound: (SportVenue, Sport) -> Void

    @Environment(\.dismiss) private var dismiss

    private var primarySport: Sport {
        if let preferredSport, venue.sports.contains(preferredSport) { return preferredSport }
        return venue.sports.first ?? .tennis
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    VenueCard(
                        venue: venue,
                        preferredSport: preferredSport,
                        userLocation: userLocation,
                        accent: accent,
                        onPlanRound: onPlanRound
                    )
                }
                .padding(SportySpacing.lg)
            }
            .background(SportyTheme.background)
            .navigationTitle(venue.district)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button { dismiss() } label: { Image(systemName: "xmark") }
                }
            }
        }
    }
}
