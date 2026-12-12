import SwiftUI

@main
struct SportyApp: App {
    @State private var appState = SportyAppState.shared

    var body: some Scene {
        WindowGroup {
            SportyHome(api: SportyAPI())
                .preferredColorScheme(appState.appearance.colorScheme)
        }
    }
}

struct PublicProfileRoute: Hashable {
    let id: String
    let name: String
}

struct DirectChatRoute: Hashable {
    let peerId: String
    let peerName: String
}

struct SportyHome: View {
    private enum Tab: Hashable { case feed, rounds, discover, profile }
    private enum Page: String, CaseIterable {
        case rounds = "Übersicht"
        case activity = "Aktivität"
    }
    private enum Sheet: Identifiable {
        case create(CreateRoundPrefill?)
        case invitation
        case partners
        case safety
        case sportSwitcher

        var id: String {
            switch self {
            case .create(let prefill): "create-\(prefill?.venue ?? "blank")"
            case .invitation: "invitation"
            case .partners: "partners"
            case .safety: "safety"
            case .sportSwitcher: "sportSwitcher"
            }
        }
    }

    let api: SportyAPI
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency
    @State private var appState = SportyAppState.shared
    @State private var shortcut = ShortcutHandoff.shared

    @State private var tab: Tab = .feed
    @State private var showComposer = false
    @State private var page: Page = .rounds
    @State private var feedPath = NavigationPath()
    @State private var roundPath: [String] = []
    @State private var sheet: Sheet?
    @State private var showOnboarding = false
    @State private var invitations: [Post] = []
    @State private var invitationError = false
    @State private var dashboard: RoundDashboard?
    @State private var error: String?
    @State private var loading = false

    private var pendingCount: Int {
        dashboard?.groups.reduce(0) { $0 + ($1.nextRound?.pendingCount ?? 0) } ?? 0
    }

    private var activeTint: Color {
        appState.effectiveAccent
    }

    private var selectedSportBinding: Binding<Sport?> {
        Binding(
            get: { appState.activeSport },
            set: { appState.activeSport = $0 }
        )
    }

    var body: some View {
        VStack(spacing: 0) {
            // Keep all 4 NavigationStacks alive so each tab preserves its own scroll & stack state!
            ZStack {
                NavigationStack(path: $feedPath) {
                    SportFeedView(
                        api: api,
                        showComposer: $showComposer,
                        selectedSport: selectedSportBinding,
                        openRound: openRound,
                        openSafetyInfo: { sheet = .safety },
                        openSportSwitcher: { sheet = .sportSwitcher },
                        openMessages: { feedPath.append("messages-inbox") },
                        openPublicProfile: { id, name in
                            feedPath.append(PublicProfileRoute(id: id, name: name))
                        }
                    )
                    .navigationDestination(for: String.self) { dest in
                        if dest == "messages-inbox" {
                            MessagesInboxView(
                                api: api,
                                openPublicProfile: { id, name in
                                    feedPath.append(PublicProfileRoute(id: id, name: name))
                                }
                            )
                        }
                    }
                    .navigationDestination(for: PublicProfileRoute.self) { route in
                        PublicProfileView(
                            api: api,
                            profileId: route.id,
                            fallbackName: route.name,
                            openRound: openRound,
                            openChat: { peerId, peerName in
                                feedPath.append(DirectChatRoute(peerId: peerId, peerName: peerName))
                            }
                        )
                    }
                    .navigationDestination(for: DirectChatRoute.self) { chat in
                        DirectChatView(
                            api: api,
                            peerId: chat.peerId,
                            peerName: chat.peerName,
                            openPublicProfile: { id, name in
                                feedPath.append(PublicProfileRoute(id: id, name: name))
                            }
                        )
                    }
                }
                .opacity(tab == .feed ? 1 : 0)
                .allowsHitTesting(tab == .feed)
                .accessibilityHidden(tab != .feed)

                NavigationStack(path: $roundPath) {
                    roundsView
                        .navigationTitle("Runden")
                        .navigationDestination(for: String.self) { id in
                            RoundDetailView(
                                id: id,
                                api: api,
                                onChange: { await refresh() },
                                onOpenRound: { nextId in openRound(nextId) }
                            )
                        }
                }
                .opacity(tab == .rounds ? 1 : 0)
                .allowsHitTesting(tab == .rounds)
                .accessibilityHidden(tab != .rounds)

                NavigationStack {
                    DiscoverPlacesView(
                        api: api,
                        selectedSport: selectedSportBinding,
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
                .opacity(tab == .discover ? 1 : 0)
                .allowsHitTesting(tab == .discover)
                .accessibilityHidden(tab != .discover)

                NavigationStack {
                    ProfileView(
                        api: api,
                        isActive: tab == .profile,
                        createPost: {
                            feedPath = NavigationPath()
                            tab = .feed
                            showComposer = true
                        },
                        openSettings: { sheet = .safety },
                        openRound: openRound
                    )
                }
                .opacity(tab == .profile ? 1 : 0)
                .allowsHitTesting(tab == .profile)
                .accessibilityHidden(tab != .profile)
            }

            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .clipped()

            // Stable 5-Slot Floating Liquid Glass Bottom Bar (Feed | Runden | Sportwechsel | Entdecken | Profil)
            floatingTabBar
                .padding(.horizontal, 14)
                .padding(.vertical, 6)
                .background(SportyTheme.background)
        }
        .tint(activeTint)
        .sheet(item: $sheet) { item in
            switch item {
            case .create(let prefill):
                CreateRoundView(
                    api: api,
                    prefill: prefill,
                    initialSport: prefill?.sport ?? appState.activeSport ?? .tennis,
                    onCreate: openRound
                )
                .tint(activeTint)
            case .partners:
                CommunityPeopleSheet(api: api, sport: appState.activeSport) { person in
                    sheet = nil
                    feedPath = NavigationPath()
                    feedPath.append(person)
                    tab = .feed
                }
                .tint(activeTint)
            case .invitation:
                OpenInvitationView(onOpen: openRound)
                    .tint(activeTint)
            case .safety:
                SafetyAndInfoView(api: api) {
                    Task { await refresh() }
                }
                .tint(activeTint)
            case .sportSwitcher:
                SportSwitcherSheet(selectedSport: selectedSportBinding)
                    .tint(activeTint)
                    .presentationDetents([.medium, .large])
                    .presentationDragIndicator(.visible)
            }
        }
        .sheet(isPresented: $showOnboarding) {
            SportyOnboardingView(api: api)
                .tint(activeTint)
                .interactiveDismissDisabled(false)
        }
        .onAppear {
            if !appState.hasCompletedOnboarding {
                showOnboarding = true
            }
            #if targetEnvironment(simulator)
            let debugRoute: String? = {
                if let ud = UserDefaults.standard.string(forKey: "sporty.debug.route"), !ud.isEmpty {
                    return ud
                }
                if let env = ProcessInfo.processInfo.environment["SPORTY_PREVIEW_ROUTE"], !env.isEmpty {
                    return env
                }
                let args = CommandLine.arguments
                if let idx = args.firstIndex(of: "--preview-route"), idx + 1 < args.count {
                    return args[idx + 1]
                }
                return nil
            }()
            if let route = debugRoute, !route.isEmpty {
                showOnboarding = false
                applyDebugPreviewRoute(route)
            }
            #endif
        }
        .onOpenURL { url in
            if let id = RoundLink.id(from: url) {
                openRound(id)
                return
            }
            if url.scheme?.lowercased() == "sporty" {
                handleAppDeepLink(url)
            }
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
        .onChange(of: appState.isDemoMode) { Task { await refresh() } }
        .task(id: scenePhase) {
            if scenePhase == .active { await refresh() }
        }
    }

    // MARK: - Stable 5-Tab Floating Liquid Glass Bar

    private var floatingTabBar: some View {
        HStack(spacing: 2) {
            tabBarButton(tab: .feed, title: "Feed", symbol: tab == .feed ? "house.fill" : "house")
            tabBarButton(tab: .rounds, title: "Runden", symbol: tab == .rounds ? "calendar.circle.fill" : "calendar", badge: pendingCount)

            // Center Slot 3: Sportwechsel (explicitly in the bottom navigation!)
            Button {
                SportyHaptics.impact(.light)
                sheet = .sportSwitcher
            } label: {
                VStack(spacing: 3) {
                    Image(systemName: appState.activeSport?.symbolName ?? "square.stack.3d.up.fill")
                        .font(.system(size: 18, weight: .semibold))
                        .foregroundStyle(activeTint)
                    HStack(spacing: 2) {
                        Text(appState.activeSport?.shortTitle ?? "Alle")
                            .font(.system(size: 10.5, weight: .bold))
                            .lineLimit(1)
                            .minimumScaleFactor(0.8)
                        Image(systemName: "chevron.up")
                            .font(.system(size: 7.5, weight: .bold))
                    }
                    .foregroundStyle(activeTint)
                }
                .frame(maxWidth: .infinity)
                .frame(minHeight: 48)
                .padding(.vertical, 4)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Sportwelt wechseln, aktuell \(appState.activeSport?.title ?? "Alle Sportarten")")

            tabBarButton(tab: .discover, title: "Entdecken", symbol: tab == .discover ? "safari.fill" : "safari")
            tabBarButton(tab: .profile, title: "Profil", symbol: tab == .profile ? "person.crop.circle.fill" : "person.crop.circle")
        }
        .padding(.horizontal, 6)
        .padding(.vertical, 5)
        .frame(maxWidth: 440)
        .modifier(FloatingNavBarGlassModifier(reduceTransparency: reduceTransparency))
    }

    private func tabBarButton(tab target: Tab, title: String, symbol: String, badge: Int = 0) -> some View {
        let isSelected = tab == target
        return Button {
            SportyHaptics.selection()
            if tab == target {
                if target == .feed { feedPath = NavigationPath() }
                if target == .rounds { roundPath = [] }
            } else {
                withAnimation(.snappy(duration: 0.2)) {
                    tab = target
                }
            }
        } label: {
            VStack(spacing: 3) {
                ZStack(alignment: .topTrailing) {
                    Image(systemName: symbol)
                        .font(.system(size: 18, weight: isSelected ? .semibold : .regular))
                    if badge > 0 {
                        Text("\(min(badge, 9))")
                            .font(.system(size: 9, weight: .bold))
                            .foregroundStyle(.white)
                            .frame(width: 15, height: 15)
                            .background(SportyTheme.danger, in: Circle())
                            .offset(x: 8, y: -5)
                    }
                }
                Text(title)
                    .font(.system(size: 10.5, weight: isSelected ? .bold : .medium))
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
            }
            .foregroundStyle(isSelected ? activeTint : Color.secondary)
            .frame(maxWidth: .infinity)
            .frame(minHeight: 48)
            .padding(.vertical, 4)
            .background(isSelected ? activeTint.opacity(0.12) : Color.clear, in: Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(title)
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }

    // MARK: - Rounds Tab (Cleaned-up Hub without double-wrapped segmented picker — Fixes UX-10)

    private var roundsView: some View {
        VStack(spacing: 0) {
            Picker("Rundenansicht", selection: $page) {
                ForEach(Page.allCases, id: \.self) { Text($0.rawValue).tag($0) }
            }
            .pickerStyle(.segmented)
            .padding(.horizontal, SportySpacing.lg)
            .padding(.vertical, 8)

            List {
                if let error {
                    Section {
                        RetryCard(message: error, tint: activeTint, retry: refresh)
                            .listRowInsets(EdgeInsets())
                            .listRowBackground(Color.clear)
                    }
                }
                if let dashboard {
                    switch page {
                    case .rounds: overview(dashboard)
                    case .activity: activity(dashboard)
                    }
                } else if error == nil {
                    Section {
                        HStack {
                            Spacer()
                            ProgressView("Runden werden geladen …")
                            Spacer()
                        }
                    }
                }
            }
            .listStyle(.insetGrouped)
            .refreshable { await refresh(); await loadInvitations() }
            .task(id: "\(tab == .rounds)-\(roundPath.isEmpty)-\(appState.activeSport?.rawValue ?? "all")-\(appState.isDemoMode)") {
                if tab == .rounds && roundPath.isEmpty { await loadInvitations() }
            }
        }
        .background(SportyTheme.groupedBackground)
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
                VStack(alignment: .leading, spacing: 12) {
                    Text("Du organisierst gerade keine bevorstehende Runde.")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                    SportyPrimaryButton(
                        title: (appState.activeSport?.worldProfile.roundVerb) ?? "Runde planen",
                        systemImage: "calendar.badge.plus",
                        tint: activeTint
                    ) {
                        sheet = .create(nil)
                    }
                }
                .padding(.vertical, 6)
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
                                : "Aktiv geplant",
                            statusTone: round.pendingCount > 0 ? .attention : .confirmed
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
        if !appState.isDemoMode {
            Section("Offene Runden") {
                if invitationError {
                    Button("Runden erneut laden") { Task { await loadInvitations() } }
                } else if invitations.isEmpty {
                    Text("Gerade sind keine Einladungen mit freien Plätzen im Feed.")
                        .font(.subheadline).foregroundStyle(.secondary)
                }
                ForEach(invitations) { post in
                    if let round = post.round, let spots = round.openSpots {
                        NavigationLink(value: round.id) {
                            RoundRow(title: round.title, sport: Sport(rawValue: post.sport),
                                     venue: round.venue, date: round.startsAt,
                                     status: "\(spots) \(spots == 1 ? "Platz" : "Plätze") frei · \(post.author)")
                        }
                    }
                }
            }
        }
        Section("Schnellzugriff") {
            if !appState.isDemoMode {
                Button { sheet = .partners } label: {
                    Label("Sportpartner finden", systemImage: "person.2")
                }
            }
            Button {
                sheet = .invitation
            } label: {
                Label("Einladungslink öffnen", systemImage: "link")
                    .foregroundStyle(.primary)
            }
            Button {
                tab = .discover
            } label: {
                Label("Berliner Sportstätten & Karte entdecken", systemImage: "map")
                    .foregroundStyle(.primary)
            }
        }
    }

    @ViewBuilder
    private func activity(_ data: RoundDashboard) -> some View {
        Section("Für Gastgeber") {
            if pendingCount == 0 {
                Text("Keine offenen Platzanfragen.").foregroundStyle(.secondary)
            }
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
            if data.requests.isEmpty {
                Text("Hier erscheinen deine Rückmeldungen zu Spielrunden.").foregroundStyle(.secondary)
            }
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

    private func handleAppDeepLink(_ url: URL) {
        let host = (url.host ?? "").lowercased()
        let parts = url.pathComponents.filter { $0 != "/" }.map { $0.lowercased() }
        sheet = nil
        switch host {
        case "feed":
            tab = .feed
        case "runden", "rounds":
            tab = .rounds
            roundPath = []
            Task { await refresh() }
        case "entdecken", "discover":
            tab = .discover
        case "profil", "profile":
            tab = .profile
        case "sportwechsel", "sports":
            sheet = .sportSwitcher
        case "sicherheit", "safety":
            sheet = .safety
        case "nachrichten", "messages":
            tab = .feed
            feedPath = NavigationPath()
            feedPath.append("messages-inbox")
        case "sport":
            if let slug = parts.first {
                appState.activeSport = Sport(rawValue: slug)
            } else {
                appState.activeSport = nil
            }
            tab = .feed
        default:
            break
        }
    }

    #if targetEnvironment(simulator)
    private func applyDebugPreviewRoute(_ route: String) {
        if route == "partners" { tab = .rounds; sheet = .partners; return }
        if route == "compose" { tab = .feed; showComposer = true; return }
        if let url = URL(string: "sporty://\(route)") {
            handleAppDeepLink(url)
        }
    }
    #endif

    private func openRound(_ id: String) {
        sheet = nil
        tab = .rounds
        roundPath = [id]
        Task { await refresh() }
    }

    private func loadInvitations() async {
        invitations = []
        invitationError = false
        guard !appState.isDemoMode else { return }
        do {
            let result = try await api.feed(appState.activeSport, openRounds: true)
            try Task.checkCancellation()
            invitations = result.posts.filter { post in
                guard let round = post.round, SportySafetyStore.shared.isPostVisible(post) else { return false }
                return round.upcoming == true && round.isHost == false && (round.openSpots ?? 0) > 0 &&
                    (round.myStatus == nil || round.myStatus == "withdrawn")
            }
        } catch {
            if !Task.isCancelled { invitationError = true }
        }
    }

    private func refresh() async {
        guard !loading else { return }
        loading = true
        defer { loading = false }

        if appState.isDemoMode {
            let now = Date()
            dashboard = RoundDashboard(
                groups: [
                    RoundDashboard.Hosted(
                        id: "demo-g1",
                        title: "Tennis-Doppel im Grunewald",
                        sport: .tennis,
                        nextRound: RoundDashboard.Hosted.NextRound(id: "demo-r1", startsAt: now.addingTimeInterval(3600 * 28), venue: "LTTC „Rot-Weiß“ e. V.", pendingCount: 1)
                    ),
                ],
                requests: [
                    RoundDashboard.Guest(
                        id: "demo-req1",
                        roundId: "demo-r2",
                        groupTitle: "BJJ Sunday Open Mat",
                        sport: .bjj,
                        venue: "BJJ Akademie Berlin",
                        startsAt: now.addingTimeInterval(3600 * 50),
                        roundState: .scheduled,
                        status: .accepted
                    ),
                ]
            )
            error = nil
            return
        }

        do {
            let fetched = try await api.dashboard()
            dashboard = fetched
            appState.hostedRoundsCount = fetched.groups.filter { $0.nextRound != nil }.count
            appState.activeRequestsCount = fetched.requests.count
            error = nil
        } catch {
            if !Task.isCancelled { self.error = error.localizedDescription }
        }
    }
}

private struct CommunityPeopleSheet: View {
    let api: SportyAPI
    let sport: Sport?
    let open: (PublicProfileRoute) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var query = ""
    @State private var authors: [Post]?
    @State private var problem: String?

    private var matches: [Post] {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
        return (authors ?? []).filter { q.isEmpty || $0.author.localizedStandardContains(q) }
    }

    var body: some View {
        NavigationStack {
            List {
                if let problem {
                    RetryCard(message: problem, tint: .primary, retry: load)
                } else if authors == nil {
                    ProgressView("Profile werden geladen …")
                } else if matches.isEmpty {
                    ContentUnavailableView("Keine passenden Profile", systemImage: "person.2",
                                           description: Text("Hier erscheinen Personen aus den neuesten öffentlichen Beiträgen."))
                } else {
                    Section("Zuletzt im Feed · \(sport?.shortTitle ?? "Alle Sportarten")") {
                        ForEach(matches) { post in
                            Button { open(PublicProfileRoute(id: post.authorId, name: post.author)) } label: {
                                HStack(spacing: 12) {
                                    SportyAvatarView(name: post.author, tint: Sport(rawValue: post.sport)?.tintColor ?? .primary, size: 44)
                                    VStack(alignment: .leading) {
                                        Text(post.author).font(.headline)
                                        Text(Sport.displayName(for: post.sport)).font(.subheadline).foregroundStyle(.secondary)
                                    }
                                    Spacer()
                                    Image(systemName: "chevron.right").foregroundStyle(.secondary)
                                }
                                .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }
            .searchable(text: $query, prompt: "Name im Feed")
            .navigationTitle("Sportpartner finden")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { Button("Fertig") { dismiss() } }
            .task { await load() }
        }
    }

    private func load() async {
        problem = nil
        do {
            let recent = try await api.feed(sport)
            var seen = Set<String>()
            authors = recent.posts.filter {
                !$0.own && !$0.authorId.isEmpty && SportySafetyStore.shared.isPostVisible($0) && seen.insert($0.authorId).inserted
            }
        } catch {
            if !Task.isCancelled { problem = error.localizedDescription }
        }
    }
}

private struct FloatingNavBarGlassModifier: ViewModifier {
    let reduceTransparency: Bool

    func body(content: Content) -> some View {
        if reduceTransparency {
            content
                .background(SportyTheme.surface, in: Capsule())
                .overlay(Capsule().strokeBorder(SportyTheme.hairline, lineWidth: 1))
                .shadow(color: .black.opacity(0.18), radius: 14, y: 6)
        } else {
            if #available(iOS 26.0, *) {
                content
                    .background(SportyTheme.surface.opacity(0.76), in: Capsule())
                    .glassEffect(.regular.interactive(), in: .capsule)
                    .shadow(color: .black.opacity(0.22), radius: 16, y: 6)
            } else {
                content
                    .background(.ultraThinMaterial, in: Capsule())
                    .overlay(Capsule().strokeBorder(Color.white.opacity(0.16), lineWidth: 0.8))
                    .shadow(color: .black.opacity(0.22), radius: 14, y: 6)
            }
        }
    }
}

// MARK: - Center Sport World Switcher Sheet

struct SportSwitcherSheet: View {
    @Binding var selectedSport: Sport?
    @Environment(\.dismiss) private var dismiss
    @State private var appState = SportyAppState.shared
    @State private var teamPickerSport: Sport?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 12) {
                    Button {
                        SportyHaptics.selection()
                        selectedSport = nil
                        dismiss()
                    } label: {
                        HStack(spacing: 12) {
                            SportyBrandMarkView(size: 36, accent: SportyBrand.accent)
                            Text("Alle Sportarten").font(.headline)
                            Spacer()
                            if selectedSport == nil { Image(systemName: "checkmark.circle.fill") }
                        }
                        .padding(14)
                        .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: 18))
                    }
                    .buttonStyle(.plain)
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 146), spacing: 12)], spacing: 12) {
                        ForEach(Sport.allCases) { sport in
                            let tint = sport.resolvedTint(selectedTeamId: appState.selectedTeams[sport.rawValue])
                            let active = selectedSport == sport
                            Button {
                                SportyHaptics.selection()
                                selectedSport = sport
                                dismiss()
                            } label: {
                                VStack(alignment: .leading, spacing: 12) {
                                    HStack {
                                        Image(systemName: sport.symbolName).font(.title2)
                                        Spacer()
                                        if active { Image(systemName: "checkmark.circle.fill") }
                                    }
                                    .foregroundStyle(tint)
                                    Text(sport.shortTitle).font(.headline)
                                        .frame(maxWidth: .infinity, alignment: .leading)
                                }
                                .padding(14)
                                .background(tint.opacity(active ? 0.18 : 0.08), in: RoundedRectangle(cornerRadius: 18))
                                .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(active ? tint : .clear, lineWidth: 2))
                            }
                            .buttonStyle(.plain)
                            .accessibilityAddTraits(active ? .isSelected : [])
                        }
                    }
                    if let sport = selectedSport, !TeamTheme.teams(for: sport).isEmpty {
                        Button { teamPickerSport = sport } label: {
                            Label(appState.activeTeamTheme?.shortName ?? "Teamfarben wählen", systemImage: "paintpalette")
                                .frame(minHeight: 44)
                        }
                    }
                }
                .padding(.horizontal)
                .padding(.bottom)
            }
            .navigationTitle("Sportart wechseln")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button { dismiss() } label: { Image(systemName: "xmark") }
                }
            }
            .sheet(item: $teamPickerSport) { sp in
                TeamThemePickerSheet(sport: sp)
                    .presentationDetents([.medium, .large])
            }
        }
    }
}

// MARK: - 1st-Launch Onboarding (Welcoming, Zero Login Gate, App Review Friendly)

struct SportyOnboardingView: View {
    let api: SportyAPI
    @Environment(\.dismiss) private var dismiss
    @State private var appState = SportyAppState.shared
    @State private var safety = SportySafetyStore.shared
    @State private var selectedSports: Set<Sport> = [.tennis, .bjj]
    @State private var name = ""

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    VStack(alignment: .leading, spacing: 10) {
                        SportyWordmarkView(accent: SportyBrand.accent)
                        Text("Dein soziales Netzwerk für Sport.")
                            .font(.title2.weight(.bold))
                        Text("Wähle deine Sportwelten — du kannst Sporty sofort als Gast nutzen, ohne Account-Zwang.")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }

                    VStack(alignment: .leading, spacing: 10) {
                        Text("Deine Sportarten")
                            .font(.subheadline.weight(.semibold))
                        ForEach(Sport.allCases) { sport in
                            let active = selectedSports.contains(sport)
                            Button {
                                SportyHaptics.selection()
                                if active {
                                    if selectedSports.count > 1 { selectedSports.remove(sport) }
                                } else {
                                    selectedSports.insert(sport)
                                }
                            } label: {
                                HStack(spacing: 12) {
                                    Image(systemName: sport.symbolName)
                                        .font(.headline)
                                        .foregroundStyle(active ? .white : sport.tintColor)
                                        .frame(width: 38, height: 38)
                                        .background(active ? sport.tintColor : sport.tintColor.opacity(0.14), in: RoundedRectangle(cornerRadius: 11, style: .continuous))
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(sport.title)
                                            .font(.subheadline.weight(.semibold))
                                            .foregroundStyle(.primary)
                                        Text(sport.worldProfile.tagline)
                                            .font(.caption)
                                            .foregroundStyle(.secondary)
                                    }
                                    Spacer()
                                    Image(systemName: active ? "checkmark.circle.fill" : "circle")
                                        .foregroundStyle(active ? sport.tintColor : .secondary)
                                }
                                .padding(12)
                                .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: SportyRadius.md, style: .continuous))
                                .overlay(
                                    RoundedRectangle(cornerRadius: SportyRadius.md, style: .continuous)
                                        .strokeBorder(active ? sport.tintColor.opacity(0.45) : Color.clear, lineWidth: 1.5)
                                )
                            }
                            .buttonStyle(.plain)
                        }
                    }

                    VStack(alignment: .leading, spacing: 6) {
                        Text("Anzeigename (optional)")
                            .font(.subheadline.weight(.semibold))
                        TextField("z. B. Willem", text: $name)
                            .padding(14)
                            .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: SportyRadius.md, style: .continuous))
                    }

                    VStack(spacing: 10) {
                        SportyPrimaryButton(title: "In Sporty starten", systemImage: "arrow.right", tint: SportyBrand.accent) {
                            finishOnboarding()
                        }
                        Button("Direkt als Gast fortfahren") {
                            finishOnboarding(skipName: true)
                        }
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(.secondary)
                        .frame(minHeight: 44)
                    }
                }
                .padding(SportySpacing.xl)
            }
            .background(SportyTheme.background)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Überspringen") { finishOnboarding(skipName: true) }
                }
            }
        }
    }

    private func finishOnboarding(skipName: Bool = false) {
        appState.favoriteSports = Sport.allCases.filter { selectedSports.contains($0) }
        if !skipName {
            let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
            if trimmed.count >= 2 {
                appState.displayName = trimmed
                appState.username = trimmed.lowercased().replacingOccurrences(of: " ", with: ".")
                safety.hasAcceptedGuidelines = true
                Task { _ = try? await api.saveCommunityProfile(name: trimmed) }
            }
        }
        appState.hasCompletedOnboarding = true
        SportyHaptics.notify(.success)
        dismiss()
    }
}

// MARK: - Shared Row Components

enum RoundStatusTone {
    case confirmed, attention, cancelled, neutral

    var color: Color {
        switch self {
        case .confirmed: SportyTheme.confirmed
        case .attention: SportyTheme.pending
        case .cancelled: SportyTheme.danger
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

// MARK: - Safety, Account, Appearance, Demo Mode & Privacy Sheet

struct SafetyAndInfoView: View {
    let api: SportyAPI
    let onSessionReset: () -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var appState = SportyAppState.shared
    @State private var safety = SportySafetyStore.shared
    @State private var accountStatus: AccountStatusResponse?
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
                            .foregroundStyle(SportyTheme.confirmed)
                    }
                }

                Section("Konto & Zugang") {
                    if let acc = accountStatus?.account {
                        LabeledContent("Angemeldet über", value: acc.provider.capitalized)
                        Button("Abmelden", role: .destructive) {
                            Task {
                                try? await api.signOutAccount()
                                accountStatus = try? await api.accountStatus()
                                statusMessage = "Vom Sporty-Konto abgemeldet."
                            }
                        }
                    } else {
                        Label("Aktiver Gastzugang (sofort nutzbar ohne Registrierung)", systemImage: "person.crop.circle.badge.checkmark")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                        if accountStatus?.providers.apple == true || accountStatus?.providers.google == true {
                            Link(destination: SportyAPI.production.appendingPathComponent("app")) {
                                Label("Mit Apple / Google auf sporty-app.de anmelden", systemImage: "arrow.up.right.square")
                            }
                        }
                    }
                }

                Section("Darstellung & Vorschau") {
                    Picker("Erscheinungsbild", selection: $appState.appearance) {
                        ForEach(SportyAppearance.allCases) { mode in
                            Text(mode.title).tag(mode)
                        }
                    }
                    .pickerStyle(.segmented)

                    Toggle(isOn: $appState.isDemoMode) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Demo-Modus (nur lokal)")
                                .font(.subheadline.weight(.medium))
                            Text("Zeigt lokale Beispiel-Beiträge, Runden & Chats ohne Änderungen an Produktionsdaten.")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                    }
                    .tint(appState.effectiveAccent)
                }

                Section("Community-Regeln") {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Respektvoller Umgang ohne Ausnahmen")
                            .font(.subheadline.weight(.semibold))
                        Text("Sporty duldet keine Belästigung, Hassrede, Diskriminierung, Spam oder unangemessene Inhalte. Du kannst über das ⋯-Menü Beiträge melden, Kommentare ausblenden oder Nutzer sofort blockieren. Gemeldete Inhalte werden sofort ausgeblendet.")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                    .padding(.vertical, 4)

                    Toggle("Community-Regeln akzeptiert", isOn: $safety.hasAcceptedGuidelines)
                        .tint(appState.effectiveAccent)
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

                Section("Datenschutz & Hilfe") {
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
            .navigationTitle("Sicherheit & Einstellungen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Fertig") { dismiss() }
                }
            }
            .task {
                accountStatus = try? await api.accountStatus()
                if let serverBlocks = try? await api.blockedProfiles() {
                    safety.mergeServerBlocks(serverBlocks)
                }
            }
            .alert("Lokale Daten zurücksetzen?", isPresented: $confirmReset) {
                Button("Abbrechen", role: .cancel) {}
                Button("Zurücksetzen", role: .destructive) {
                    safety.resetLocalSession(for: api.baseURL)
                    appState.resetProfileData()
                    onSessionReset()
                    statusMessage = "Lokale Sitzung und Einstellungen wurden zurückgesetzt."
                }
            } message: {
                Text("Dabei werden deine lokale Gastsitzung, Profildaten, ausgeblendete Beiträge und lokale Blockierungen auf diesem Gerät gelöscht.")
            }
        }
    }

    private func unblock(_ profile: BlockedProfile) async {
        safety.unblockUser(id: profile.id)
        try? await api.setBlock(profileId: profile.id, blocked: false)
        statusMessage = "Blockierung für \(profile.name) wurde aufgehoben."
    }
}
