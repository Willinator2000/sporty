import SwiftUI

@main
struct SportyApp: App {
    var body: some Scene {
        WindowGroup {
            SportyHome(api: SportyAPI())
                .tint(Color(red: 0.72, green: 0.31, blue: 0.16))
        }
    }
}

struct SportyHome: View {
    private enum Tab: Hashable { case rounds, feed }
    private enum Page: String, CaseIterable {
        case rounds = "Übersicht"
        case activity = "Aktivität"
    }
    private enum Sheet: String, Identifiable {
        case create, invitation
        var id: String { rawValue }
    }

    let api: SportyAPI
    @Environment(\.scenePhase) private var scenePhase
    @State private var shortcut = ShortcutHandoff.shared
    @State private var tab = Tab.rounds
    @State private var page = Page.rounds
    @State private var roundPath: [String] = []
    @State private var sheet: Sheet?
    @State private var dashboard: RoundDashboard?
    @State private var error: String?
    @State private var loading = false

    private var pendingCount: Int {
        dashboard?.groups.reduce(0) { $0 + ($1.nextRound?.pendingCount ?? 0) } ?? 0
    }

    var body: some View {
        TabView(selection: $tab) {
            NavigationStack(path: $roundPath) {
                rounds
                    .navigationTitle("Sporty")
                    .navigationDestination(for: String.self) { id in
                        RoundDetailView(id: id, api: api, onChange: { await refresh() })
                    }
            }
            .tabItem { Label("Runden", systemImage: "calendar") }
            .badge(pendingCount)
            .tag(Tab.rounds)

            NavigationStack {
                SportFeedView(api: api, openRound: openRound)
            }
            .tabItem { Label("Feed", systemImage: "rectangle.stack") }
            .tag(Tab.feed)
        }
        .sheet(item: $sheet) { item in
            switch item {
            case .create: CreateRoundView(api: api, onCreate: openRound)
            case .invitation: OpenInvitationView(onOpen: openRound)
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
                sheet = .create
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
                    Button("Neue Runde", systemImage: "calendar.badge.plus") { sheet = .create }
                    Button("Einladungslink öffnen", systemImage: "link") { sheet = .invitation }
                } label: {
                    Label("Rundenaktionen", systemImage: "plus.circle")
                }
            }
        }
    }

    @ViewBuilder
    private func overview(_ data: RoundDashboard) -> some View {
        Section("Meine nächsten Runden") {
            if !data.groups.contains(where: { $0.nextRound != nil }) {
                Text("Du organisierst gerade keine bevorstehende Runde.")
                    .foregroundStyle(.secondary)
                Button("Runde planen", systemImage: "calendar.badge.plus") { sheet = .create }
            }
            ForEach(data.groups) { group in
                if let round = group.nextRound {
                    NavigationLink(value: round.id) {
                        RoundRow(title: group.title, sport: group.sport.title, venue: round.venue, date: round.startsAt)
                    }
                }
            }
        }
        Section("Einladungen") {
            Button("Einladungslink öffnen", systemImage: "link") { sheet = .invitation }
        }
    }

    @ViewBuilder
    private func activity(_ data: RoundDashboard) -> some View {
        Section("Für Gastgeber") {
            if pendingCount == 0 { Text("Keine offenen Platzanfragen.").foregroundStyle(.secondary) }
            ForEach(data.groups) { group in
                if let round = group.nextRound, round.pendingCount > 0 {
                    NavigationLink(value: round.id) {
                        RoundRow(title: group.title, sport: group.sport.title, venue: round.venue,
                                 date: round.startsAt, status: round.pendingCount == 1
                                     ? "1 offene Anfrage" : "\(round.pendingCount) offene Anfragen")
                    }
                }
            }
        }
        Section("Meine Platzanfragen") {
            if data.requests.isEmpty { Text("Hier erscheinen deine Rückmeldungen.").foregroundStyle(.secondary) }
            ForEach(data.requests) { request in
                NavigationLink(value: request.roundId) {
                    RoundRow(title: request.groupTitle, sport: request.sport.title, venue: request.venue,
                             date: request.startsAt, status: request.outcome)
                }
            }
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

struct RoundRow: View {
    let title: String
    let sport: String
    let venue: String
    let date: Date
    var status: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(sport).font(.caption).foregroundStyle(.secondary)
            Text(title).font(.headline)
            Text(date.formatted(date: .abbreviated, time: .shortened) + " · " + venue)
                .font(.subheadline).foregroundStyle(.secondary)
            if let status {
                Text(status).font(.subheadline.weight(.semibold))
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
