import SwiftUI

extension Sport {
    var tintColor: Color {
        let (r, g, b) = accentRGB
        return Color(red: r, green: g, blue: b)
    }
}

enum SportyBrand {
    static let accent = Color(red: 0.87, green: 0.39, blue: 0.25)
}

/// Applies native iOS 26 Liquid Glass on custom floating filter capsules with an iOS 18 Material fallback.
struct SportyGlassPillModifier: ViewModifier {
    let selected: Bool
    let tint: Color

    func body(content: Content) -> some View {
        if #available(iOS 26.0, *) {
            if selected {
                content
                    .foregroundStyle(.white)
                    .background(tint, in: .capsule)
            } else {
                content
                    .foregroundStyle(.primary)
                    .glassEffect(.regular.interactive(), in: .capsule)
            }
        } else {
            if selected {
                content
                    .foregroundStyle(.white)
                    .background(tint, in: .capsule)
            } else {
                content
                    .foregroundStyle(.primary)
                    .background(.regularMaterial, in: .capsule)
            }
        }
    }
}

extension View {
    func sportyGlassPill(selected: Bool, tint: Color = SportyBrand.accent) -> some View {
        modifier(SportyGlassPillModifier(selected: selected, tint: tint))
    }
}

@main
struct SportyApp: App {
    var body: some Scene {
        WindowGroup {
            SportyHome(api: SportyAPI())
        }
    }
}

struct SportyHome: View {
    private enum Tab: Hashable { case feed, rounds, discover }
    private enum Page: String, CaseIterable {
        case rounds = "Übersicht"
        case activity = "Aktivität"
    }
    private enum Sheet: Identifiable {
        case create(CreateRoundPrefill?)
        case invitation
        case safety

        var id: String {
            switch self {
            case .create(let prefill): "create-\(prefill?.venue ?? "blank")"
            case .invitation: "invitation"
            case .safety: "safety"
            }
        }
    }

    let api: SportyAPI
    @Environment(\.scenePhase) private var scenePhase
    @State private var shortcut = ShortcutHandoff.shared
    @State private var tab = Tab.rounds
    @State private var page = Page.rounds
    @State private var selectedSport: Sport?
    @State private var roundPath: [String] = []
    @State private var sheet: Sheet?
    @State private var dashboard: RoundDashboard?
    @State private var error: String?
    @State private var loading = false

    private var pendingCount: Int {
        dashboard?.groups.reduce(0) { $0 + ($1.nextRound?.pendingCount ?? 0) } ?? 0
    }

    private var activeTint: Color {
        selectedSport?.tintColor ?? SportyBrand.accent
    }

    var body: some View {
        TabView(selection: $tab) {
            NavigationStack {
                SportFeedView(
                    api: api,
                    selectedSport: $selectedSport,
                    openRound: openRound,
                    openSafetyInfo: { sheet = .safety }
                )
            }
            .tabItem { Label("Feed", systemImage: "rectangle.stack") }
            .tag(Tab.feed)

            NavigationStack(path: $roundPath) {
                rounds
                    .navigationTitle("Runden")
                    .navigationDestination(for: String.self) { id in
                        RoundDetailView(id: id, api: api, onChange: { await refresh() })
                    }
            }
            .tabItem { Label("Runden", systemImage: "calendar") }
            .badge(pendingCount)
            .tag(Tab.rounds)

            NavigationStack {
                DiscoverPlacesView(
                    selectedSport: $selectedSport,
                    onPlanRound: { venue, sport in
                        sheet = .create(
                            CreateRoundPrefill(
                                sport: sport,
                                venue: venue.name,
                                address: venue.address,
                                bookingURL: venue.bookingURL,
                                bookingLabel: venue.bookingLabel
                            )
                        )
                    }
                )
            }
            .tabItem { Label("Entdecken", systemImage: "map") }
            .tag(Tab.discover)
        }
        .tint(activeTint)
        .sheet(item: $sheet) { item in
            switch item {
            case .create(let prefill):
                CreateRoundView(
                    api: api,
                    prefill: prefill,
                    initialSport: prefill?.sport ?? selectedSport ?? .tennis,
                    onCreate: openRound
                )
            case .invitation:
                OpenInvitationView(onOpen: openRound)
            case .safety:
                SafetyAndInfoView(api: api) {
                    Task { await refresh() }
                }
            }
        }
        .onOpenURL { url in
            if let id = RoundLink.id(from: url) { openRound(id) }
        }
        .onChange(of: shortcut.destination, initial: true) { _, destination in
            guard let destination else { return }
            tab = .rounds
            roundPath = []
            switch destination {
            case .activity:
                sheet = nil
                page = .activity
                Task { await refresh() }
            case .createRound:
                sheet = .create(nil)
            }
            shortcut.destination = nil
        }
        .task(id: scenePhase) {
            if scenePhase == .active { await refresh() }
        }
    }

    private var rounds: some View {
        List {
            Section {
                Picker("Rundenansicht", selection: $page) {
                    ForEach(Page.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)
            }
            if let error {
                Section { RetryRow(message: error, retry: refresh) }
            }
            if let dashboard {
                switch page {
                case .rounds: overview(dashboard)
                case .activity: activity(dashboard)
                }
            } else if error == nil {
                Section { ProgressView("Runden werden geladen …") }
            }
        }
        .refreshable { await refresh() }
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Menu {
                    Button("Neue Runde", systemImage: "calendar.badge.plus") { sheet = .create(nil) }
                    Button("Einladungslink öffnen", systemImage: "link") { sheet = .invitation }
                    Divider()
                    Button("Sicherheit & Info", systemImage: "shield.lefthalf.filled") { sheet = .safety }
                } label: {
                    Label("Rundenaktionen", systemImage: "plus")
                }
            }
        }
    }

    @ViewBuilder
    private func overview(_ data: RoundDashboard) -> some View {
        Section("Ich organisiere") {
            if !data.groups.contains(where: { $0.nextRound != nil }) {
                Text("Du organisierst gerade keine bevorstehende Runde.")
                    .foregroundStyle(.secondary)
                Button("Runde planen", systemImage: "calendar.badge.plus") { sheet = .create(nil) }
            }
            ForEach(data.groups) { group in
                if let round = group.nextRound {
                    NavigationLink(value: round.id) {
                        RoundRow(
                            title: group.title,
                            sport: group.sport,
                            venue: round.venue,
                            date: round.startsAt,
                            status: round.pendingCount > 0
                                ? (round.pendingCount == 1 ? "1 offene Anfrage" : "\(round.pendingCount) offene Anfragen")
                                : nil,
                            statusTone: round.pendingCount > 0 ? .attention : .neutral
                        )
                    }
                }
            }
        }
        if !data.requests.isEmpty {
            Section("Meine Anfragen") {
                ForEach(data.requests) { request in
                    NavigationLink(value: request.roundId) {
                        RoundRow(
                            title: request.groupTitle,
                            sport: request.sport,
                            venue: request.venue,
                            date: request.startsAt,
                            status: request.outcome,
                            statusTone: statusTone(for: request)
                        )
                    }
                }
            }
        }
        Section("Einladungen") {
            Button("Einladungslink öffnen", systemImage: "link") { sheet = .invitation }
            Button("Berliner Sportstätten entdecken", systemImage: "map") { tab = .discover }
        }
    }

    @ViewBuilder
    private func activity(_ data: RoundDashboard) -> some View {
        Section("Für Gastgeber") {
            if pendingCount == 0 { Text("Keine offenen Platzanfragen.").foregroundStyle(.secondary) }
            ForEach(data.groups) { group in
                if let round = group.nextRound, round.pendingCount > 0 {
                    NavigationLink(value: round.id) {
                        RoundRow(
                            title: group.title,
                            sport: group.sport,
                            venue: round.venue,
                            date: round.startsAt,
                            status: round.pendingCount == 1
                                ? "1 offene Anfrage" : "\(round.pendingCount) offene Anfragen",
                            statusTone: .attention
                        )
                    }
                }
            }
        }
        Section("Meine Platzanfragen") {
            if data.requests.isEmpty { Text("Hier erscheinen deine Rückmeldungen.").foregroundStyle(.secondary) }
            ForEach(data.requests) { request in
                NavigationLink(value: request.roundId) {
                    RoundRow(
                        title: request.groupTitle,
                        sport: request.sport,
                        venue: request.venue,
                        date: request.startsAt,
                        status: request.outcome,
                        statusTone: statusTone(for: request)
                    )
                }
            }
        }
    }

    private func statusTone(for request: RoundDashboard.Guest) -> RoundStatusTone {
        if request.roundState == .cancelled { return .cancelled }
        switch request.status {
        case .accepted: return .confirmed
        case .pending: return .attention
        case .declined, .withdrawn: return .neutral
        }
    }

    private func openRound(_ id: String) {
        sheet = nil
        tab = .rounds
        roundPath = [id]
        Task { await refresh() }
    }

    private func refresh() async {
        guard !loading else { return }
        loading = true
        defer { loading = false }
        do {
            dashboard = try await api.dashboard()
            error = nil
        } catch {
            if !Task.isCancelled { self.error = error.localizedDescription }
        }
    }
}

enum RoundStatusTone {
    case confirmed, attention, cancelled, neutral

    var color: Color {
        switch self {
        case .confirmed: .green
        case .attention: .orange
        case .cancelled: .red
        case .neutral: .secondary
        }
    }

    var icon: String {
        switch self {
        case .confirmed: "checkmark.circle.fill"
        case .attention: "clock.fill"
        case .cancelled: "xmark.circle.fill"
        case .neutral: "info.circle"
        }
    }
}

struct RoundRow: View {
    let title: String
    let sport: Sport?
    var sportLabel: String? = nil
    let venue: String
    let date: Date
    var status: String? = nil
    var statusTone: RoundStatusTone = .neutral

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 6) {
                if let sport {
                    Image(systemName: sport.symbolName)
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(sport.tintColor)
                }
                Text(sportLabel ?? sport?.title ?? "Sporty")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.secondary)
            }
            Text(title).font(.headline)
            Text(date.formatted(date: .abbreviated, time: .shortened) + " · " + venue)
                .font(.subheadline)
                .foregroundStyle(.secondary)
            if let status {
                Label(status, systemImage: statusTone.icon)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(statusTone.color)
                    .padding(.horizontal, 9)
                    .padding(.vertical, 4)
                    .background(statusTone.color.opacity(0.14), in: .capsule)
            }
        }
        .padding(.vertical, 4)
    }
}

struct RetryRow: View {
    let message: String
    let retry: () async -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(message).foregroundStyle(.secondary)
            Button("Erneut versuchen") { Task { await retry() } }
        }
    }
}

struct SafetyAndInfoView: View {
    let api: SportyAPI
    let onSessionReset: () -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var safety = SportySafetyStore.shared
    @State private var confirmReset = false
    @State private var statusMessage: String?

    private var versionLabel: String {
        let short = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "0.2.0"
        let build = Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "1"
        return "Sporty \(short) (\(build))"
    }

    var body: some View {
        NavigationStack {
            List {
                if let statusMessage {
                    Section {
                        Label(statusMessage, systemImage: "checkmark.circle.fill")
                            .font(.footnote)
                            .foregroundStyle(.green)
                    }
                }

                Section("Community-Regeln") {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Respektvoller Umgang ohne Ausnahmen")
                            .font(.subheadline.weight(.semibold))
                        Text("Sporty duldet keine Belästigung, Hassrede, Diskriminierung, Spam oder unangemessene Inhalte. Über das ⋯-Menü kannst du mit deinem Profil Beiträge melden, Kommentare auf deinem Gerät ausblenden und Nutzer blockieren.")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                    .padding(.vertical, 4)

                    Toggle("Community-Regeln akzeptiert", isOn: $safety.hasAcceptedGuidelines)
                        .tint(SportyBrand.accent)
                }

                Section("Blockierte Nutzer") {
                    if safety.blockedUsers.isEmpty {
                        Text("Du hast aktuell niemanden blockiert.")
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(safety.blockedUsers) { profile in
                            HStack {
                                Text(profile.name)
                                Spacer()
                                Button("Aufheben") {
                                    Task { await unblock(profile) }
                                }
                                .buttonStyle(.bordered)
                                .controlSize(.small)
                            }
                        }
                    }
                }

                if !safety.hiddenPostIds.isEmpty || !safety.hiddenCommentIds.isEmpty {
                    Section("Ausgeblendete Inhalte") {
                        let count = safety.hiddenPostIds.count + safety.hiddenCommentIds.count
                        Button("Alle \(count) ausgeblendeten Inhalte wieder einblenden") {
                            safety.clearHiddenContent()
                            statusMessage = "Ausgeblendete Inhalte wurden zurückgesetzt."
                        }
                    }
                }

                Section("Datenschutz & Gastsitzung") {
                    Text("Die Sporty iOS-App nutzt eine eigene Gastsitzung getrennt von Safari, speichert nur die für Runden und Community nötigen Angaben und verwendet kein Werbe-Tracking.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .padding(.vertical, 2)

                    Link(destination: SportyAPI.production) {
                        Label("Sporty-Website öffnen (sporty-app.de)", systemImage: "globe")
                    }

                    Button("Lokale Sitzung & Daten zurücksetzen", role: .destructive) {
                        confirmReset = true
                    }
                }

                Section("App") {
                    LabeledContent("Version", value: versionLabel)
                }
            }
            .navigationTitle("Sicherheit & Info")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Fertig") { dismiss() }
                }
            }
            .task {
                if let serverBlocks = try? await api.blockedProfiles() {
                    safety.mergeServerBlocks(serverBlocks)
                }
            }
            .alert("Lokale Sitzung zurücksetzen?", isPresented: $confirmReset) {
                Button("Abbrechen", role: .cancel) {}
                Button("Zurücksetzen", role: .destructive) {
                    safety.resetLocalSession(for: api.baseURL)
                    onSessionReset()
                    statusMessage = "Lokale Sitzung und Einstellungen wurden zurückgesetzt."
                }
            } message: {
                Text("Dabei werden deine lokale Gastsitzung, ausgeblendete Beiträge und lokale Blockierungen auf diesem Gerät gelöscht.")
            }
        }
    }

    private func unblock(_ profile: BlockedProfile) async {
        safety.unblockUser(id: profile.id)
        try? await api.setBlock(profileId: profile.id, blocked: false)
        statusMessage = "Blockierung für \(profile.name) wurde aufgehoben."
    }
}
