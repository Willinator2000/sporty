import SceneKit
import SwiftUI
import UIKit

// MARK: - Instagram-Inspired Profile View (Tab 5)

struct ProfileView: View {
    let api: SportyAPI
    let isActive: Bool
    let createPost: () -> Void
    let openSettings: () -> Void
    let openRound: (String) -> Void

    private enum ProfileTab: String, CaseIterable {
        case posts = "Beiträge"
        case activity = "Aktivitäten"
        case saved = "Gespeichert"

        var icon: String {
            switch self {
            case .posts: "square.grid.3x3"
            case .activity: "figure.run"
            case .saved: "bookmark"
            }
        }
    }

    @State private var appState = SportyAppState.shared
    @State private var selectedTab: ProfileTab = .posts
    @State private var feedPosts: [Post] = []
    @State private var openedPost: Post?
    @State private var personalProfile: PublicProfileResponse?
    @State private var profileError: String?
    @State private var viewer: CommunityViewer?
    @State private var showEditProfile = false
    @State private var showTrophies = false
    @State private var showLogTraining = false
    @State private var loading = false

    private var accent: Color { appState.effectiveAccent }

    private var ownPosts: [Post] {
        personalProfile?.posts ?? feedPosts.filter(\.own)
    }

    private var savedPosts: [Post] {
        feedPosts.filter { appState.savedPostIds.contains($0.id) }
    }

    private var milestones: [UserMilestone] {
        appState.evaluateMilestones()
    }

    private var unlockedMilestones: [UserMilestone] {
        milestones.filter(\.unlocked)
    }

    private var displayTitle: String {
        let name = appState.displayName.trimmingCharacters(in: .whitespacesAndNewlines)
        if !name.isEmpty { return name }
        if let v = viewer?.name, !v.isEmpty { return v }
        return "Sporty Gast"
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                // Instagram-style Identity Header (Avatar + 3 Stats)
                HStack(spacing: 20) {
                    SportyAvatarView(name: displayTitle, tint: accent, size: 78)

                    HStack(spacing: 0) {
                        let stats = personalProfile?.stats
                        let empty: Int? = viewer == nil && !loading && profileError == nil ? 0 : nil
                        statBlock(value: stats?.postCount ?? (appState.isDemoMode ? ownPosts.count : empty), label: "Beiträge")
                        statBlock(value: appState.isDemoMode ? nil : stats?.followerCount ?? empty, label: "Follower")
                        statBlock(value: appState.isDemoMode ? nil : stats?.followingCount ?? empty, label: "Gefolgt")
                    }
                    .frame(maxWidth: .infinity)
                }
                .padding(.horizontal, SportySpacing.lg)

                if let profileError {
                    RetryCard(message: profileError, tint: accent, retry: load)
                        .padding(.horizontal, SportySpacing.lg)
                }

                // Name, City, Bio & Sport Levels
                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 6) {
                        Text(displayTitle)
                            .font(.headline)
                        Text("· \(appState.city)")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }

                    if !appState.bio.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                        Text(appState.bio)
                            .font(.subheadline)
                            .foregroundStyle(.primary)
                            .fixedSize(horizontal: false, vertical: true)
                    }

                    // Sports & Levels strip
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(appState.favoriteSports) { sport in
                                let level = appState.sportLevels[sport.rawValue]?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
                                let sTint = sport.resolvedTint(selectedTeamId: appState.selectedTeams[sport.rawValue])
                                HStack(spacing: 5) {
                                    Image(systemName: sport.symbolName)
                                        .font(.caption.weight(.semibold))
                                        .foregroundStyle(sTint)
                                    Text(level.isEmpty ? sport.shortTitle : "\(sport.shortTitle) · \(level)")
                                        .font(.caption.weight(.semibold))
                                        .foregroundStyle(.primary)
                                }
                                .padding(.horizontal, 10)
                                .padding(.vertical, 6)
                                .background(SportyTheme.surface, in: .capsule)
                                .overlay(Capsule().strokeBorder(sTint.opacity(0.25), lineWidth: 1))
                            }
                        }
                    }
                    .padding(.top, 2)
                }
                .padding(.horizontal, SportySpacing.lg)

                // Action Row: Edit Profile + Share Profile (Instagram-style 2-button row above Trophy Showcase strip)
                HStack(spacing: 10) {
                    SportySecondaryButton(title: "Profil bearbeiten", systemImage: "pencil", tint: .primary) {
                        showEditProfile = true
                    }
                    if let viewer, !appState.isDemoMode {
                        ShareLink(item: SportyAPI.production.appending(queryItems: [URLQueryItem(name: "profil", value: viewer.id)]), subject: Text("\(displayTitle) auf Sporty")) {
                        HStack(spacing: 6) {
                            Image(systemName: "square.and.arrow.up")
                                .font(.subheadline.weight(.semibold))
                            Text("Profil teilen")
                                .font(.subheadline.weight(.semibold))
                        }
                        .foregroundStyle(accent)
                        .frame(maxWidth: .infinity)
                        .frame(minHeight: 44)
                        .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: SportyRadius.md, style: .continuous))
                        .overlay(RoundedRectangle(cornerRadius: SportyRadius.md, style: .continuous).strokeBorder(SportyTheme.hairline, lineWidth: 0.7))
                    }
                    }
                }
                .padding(.horizontal, SportySpacing.lg)

                // Compact Pinned Trophy Showcase Strip (1-tap to 3D Viewer)
                trophyShowcaseStrip
                    .padding(.horizontal, SportySpacing.lg)

                // 3-Segment Instagram Tab Switcher (Posts / Activities / Saved)
                HStack(spacing: 0) {
                    ForEach(ProfileTab.allCases, id: \.self) { tab in
                        let isSelected = selectedTab == tab
                        Button {
                            SportyHaptics.selection()
                            withAnimation(.snappy(duration: 0.22)) { selectedTab = tab }
                        } label: {
                            VStack(spacing: 8) {
                                HStack(spacing: 5) {
                                    Image(systemName: tab.icon)
                                        .font(.subheadline.weight(.semibold))
                                    Text(tab.rawValue)
                                        .font(.caption.weight(.semibold))
                                }
                                .foregroundStyle(isSelected ? accent : .secondary)

                                Rectangle()
                                    .fill(isSelected ? accent : Color.clear)
                                    .frame(height: 2)
                            }
                            .frame(maxWidth: .infinity)
                            .padding(.top, 6)
                        }
                        .buttonStyle(.plain)
                    }
                }
                .overlay(alignment: .bottom) {
                    Divider().overlay(SportyTheme.hairline)
                }

                // Active Profile Tab Body
                switch selectedTab {
                case .posts:
                    if !loading && ownPosts.isEmpty && profileError == nil {
                        VStack(spacing: 12) {
                            Image(systemName: "photo.on.rectangle.angled").font(.largeTitle).foregroundStyle(accent)
                            Text("Dein erster Beitrag").font(.headline)
                            Text("Teile ein Foto oder finde jemanden zum Mitspielen.")
                                .foregroundStyle(.secondary).multilineTextAlignment(.center)
                            Button("Beitrag erstellen", action: createPost)
                                .buttonStyle(.borderedProminent).tint(accent)
                        }
                        .frame(maxWidth: .infinity)
                        .padding()
                    } else {
                        postsGrid(ownPosts, emptyTitle: "Keine Beiträge", emptySubtitle: "")
                    }
                case .activity:
                    activityLogSection
                case .saved:
                    postsGrid(savedPosts, emptyTitle: "Keine gespeicherten Beiträge", emptySubtitle: "Tippe im Feed auf das Lesezeichen, um Beiträge hier zu sammeln.")
                }

            }
            .padding(.top, 8)
        }
        .background(SportyTheme.background)
        .navigationTitle("@\(appState.resolvedHandle)")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                Button {
                    showLogTraining = true
                } label: {
                    Image(systemName: "plus")
                }
                .accessibilityLabel("Aktivität eintragen")

                Button(action: openSettings) {
                    Image(systemName: "gearshape")
                }
                .accessibilityLabel("Einstellungen und Konto")
            }
        }
        .refreshable { await load() }
        .task(id: "\(isActive)-\(appState.isDemoMode)-\(appState.communityRevision)") {
            if isActive { await load() }
        }
        .sheet(item: $openedPost) { post in
            ProfileGallery(posts: selectedTab == .saved ? savedPosts : ownPosts, initial: post, baseURL: api.baseURL)
        }
        .sheet(isPresented: $showEditProfile) {
            EditProfileSheet(api: api, accent: accent) { savedViewer in
                if let savedViewer {
                    viewer = savedViewer
                    appState.communityRevision += 1
                }
            }
            .tint(accent)
        }
        .sheet(isPresented: $showLogTraining) {
            AddTrainingEntrySheet(accent: accent)
                .tint(accent)
        }
        .navigationDestination(isPresented: $showTrophies) {
            TrophyShowcaseView(api: api, accent: accent)
        }
        #if targetEnvironment(simulator)
        .onAppear {
            if UserDefaults.standard.bool(forKey: "sporty.debug.openTrophies") {
                showTrophies = true
            }
        }
        #endif
    }

    private func statBlock(value: Int?, label: String) -> some View {
        VStack(spacing: 2) {
            Text(value.map { $0.formatted() } ?? "–")
                .font(.headline.monospacedDigit())
            Text(label)
                .font(.caption)
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity)
    }

    private var trophyShowcaseStrip: some View {
        Button {
            SportyHaptics.selection()
            showTrophies = true
        } label: {
            HStack(spacing: 12) {
                ZStack {
                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .fill(
                            LinearGradient(
                                colors: [Color(sportyHex: "#D4AF37").opacity(0.28), accent.opacity(0.14)],
                                startPoint: .topLeading,
                                endPoint: .bottomTrailing
                            )
                        )
                        .frame(width: 44, height: 44)
                    Image(systemName: "trophy.fill")
                        .font(.title3)
                        .foregroundStyle(Color(sportyHex: "#E3B848"))
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text("Trophäenvitrine · 3D")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(.primary)
                    Text("\(unlockedMilestones.count) von \(milestones.count) Erfolgen · Katalog 2000–2026")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                Spacer()
                Image(systemName: "chevron.right")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.secondary)
            }
            .padding(12)
            .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: SportyRadius.lg, style: .continuous))
        }
        .buttonStyle(.plain)
    }

    @ViewBuilder
    private func postsGrid(_ items: [Post], emptyTitle: String, emptySubtitle: String) -> some View {
        if loading && items.isEmpty {
            HStack {
                Spacer()
                ProgressView()
                Spacer()
            }
            .padding(.vertical, 40)
        } else if items.isEmpty {
            ContentUnavailableView(
                emptyTitle,
                systemImage: selectedTab.icon,
                description: Text(emptySubtitle)
            )
            .padding(.top, 24)
        } else {
            let cols = [GridItem(.flexible(), spacing: 2), GridItem(.flexible(), spacing: 2), GridItem(.flexible(), spacing: 2)]
            LazyVGrid(columns: cols, spacing: 2) {
                ForEach(items) { post in
                    let sportTint = Sport(rawValue: post.sport)?.tintColor ?? accent
                    Group {
                        if let media = post.mediaUrl, media.hasPrefix("/api/community/posts/"),
                           let url = URL(string: media, relativeTo: api.baseURL) {
                            SportyCachedImage(url: url, aspectRatio: 1.0)
                        } else {
                            ZStack(alignment: .bottomLeading) {
                                sportTint.opacity(0.16)
                                VStack(alignment: .leading, spacing: 4) {
                                    Image(systemName: Sport(rawValue: post.sport)?.symbolName ?? "sportscourt")
                                        .font(.caption.weight(.bold))
                                        .foregroundStyle(sportTint)
                                    Text(post.text.isEmpty ? (post.round?.title ?? "Beitrag") : post.text)
                                        .font(.caption2.weight(.medium))
                                        .foregroundStyle(.primary)
                                        .lineLimit(4)
                                }
                                .padding(8)
                            }
                            .aspectRatio(1, contentMode: .fit)
                        }
                    }
                    .onTapGesture {
                        if let roundId = post.round?.id {
                            openRound(roundId)
                        } else {
                            openedPost = post
                        }
                    }
                    .accessibilityAddTraits(.isButton)
                    .accessibilityLabel(post.text.isEmpty ? "Beitrag öffnen" : post.text)
                }
            }
        }
    }

    private var activityLogSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Trainings- & Aktivitätslog")
                        .font(.subheadline.weight(.semibold))
                    Text("Abgeschlossene Einheiten schalten persönliche Meilensteine frei.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                Spacer()
                Button {
                    showLogTraining = true
                } label: {
                    Label("Eintragen", systemImage: "plus")
                        .font(.caption.weight(.semibold))
                        .padding(.horizontal, 12)
                        .padding(.vertical, 7)
                        .foregroundStyle(.white)
                        .background(accent, in: .capsule)
                }
                .buttonStyle(.plain)
            }
            .padding(.horizontal, SportySpacing.lg)

            if appState.trainingLog.isEmpty {
                ContentUnavailableView(
                    "Noch keine Aktivitäten erfasst",
                    systemImage: "figure.run",
                    description: Text("Trage Trainings, Matches oder Läufe ein, um deine Serie und Meilensteine zu verfolgen.")
                )
                .padding(.top, 12)
            } else {
                VStack(spacing: 10) {
                    ForEach(appState.trainingLog) { entry in
                        HStack(spacing: 12) {
                            Button {
                                SportyHaptics.impact(.light)
                                appState.toggleTrainingComplete(id: entry.id)
                            } label: {
                                Image(systemName: entry.completed ? "checkmark.circle.fill" : "circle")
                                    .font(.title3)
                                    .foregroundStyle(entry.completed ? SportyTheme.confirmed : .secondary)
                            }
                            .buttonStyle(.plain)

                            VStack(alignment: .leading, spacing: 2) {
                                Text(entry.title)
                                    .font(.subheadline.weight(.semibold))
                                    .strikethrough(entry.completed, color: .secondary)
                                Text("\(entry.sport.shortTitle) · \(entry.kind.title) · \(entry.durationMinutes) Min. · \(entry.date.formatted(date: .abbreviated, time: .omitted))")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                            Spacer()
                            Button(role: .destructive) {
                                appState.deleteTrainingEntry(id: entry.id)
                            } label: {
                                Image(systemName: "trash")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                    .frame(width: 32, height: 32)
                            }
                            .buttonStyle(.plain)
                        }
                        .padding(12)
                        .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: SportyRadius.md, style: .continuous))
                    }
                }
                .padding(.horizontal, SportySpacing.lg)
            }
        }
    }

    private func load() async {
        loading = true
        defer { loading = false }
        profileError = nil
        if appState.isDemoMode {
            personalProfile = nil
            viewer = nil
            feedPosts = DemoDataProvider.posts(for: nil)
            return
        }
        do {
            let result = try await api.feed(nil)
            try Task.checkCancellation()
            if result.viewer?.id != viewer?.id { personalProfile = nil }
            feedPosts = result.posts
            viewer = result.viewer
            if let v = result.viewer {
                if appState.displayName.isEmpty { appState.displayName = v.name }
                let profile = try await api.publicProfile(id: v.id)
                try Task.checkCancellation()
                personalProfile = profile
                if let stats = profile.stats { appState.publishedPostsCount = stats.postCount }
            }
        } catch {
            if !Task.isCancelled { profileError = error.localizedDescription }
        }
    }
}

private struct ProfileGallery: View {
    let posts: [Post]
    let baseURL: URL
    @State private var selection: String
    @Environment(\.dismiss) private var dismiss

    init(posts: [Post], initial: Post, baseURL: URL) {
        self.posts = posts.filter { $0.round == nil }
        self.baseURL = baseURL
        _selection = State(initialValue: initial.id)
    }

    var body: some View {
        NavigationStack {
            TabView(selection: $selection) {
                ForEach(posts) { post in
                    ScrollView {
                        VStack(alignment: .leading, spacing: 14) {
                            Label(post.author, systemImage: Sport(rawValue: post.sport)?.symbolName ?? "person")
                                .font(.headline).padding(.horizontal)
                            if let path = post.mediaUrl, path.hasPrefix("/api/community/posts/"),
                               let url = URL(string: path, relativeTo: baseURL) {
                                SportyCachedImage(url: url, aspectRatio: 0.8)
                            }
                            Text(post.text).padding(.horizontal)
                            Text(post.createdAt, style: .relative).font(.caption).foregroundStyle(.secondary).padding(.horizontal)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.bottom, 56)
                    }
                    .tag(post.id)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            .navigationTitle("\((posts.firstIndex { $0.id == selection } ?? 0) + 1) von \(posts.count)")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { Button("Fertig") { dismiss() } }
        }
    }
}

// MARK: - Public Profile View (Tap any Author in Feed / Comments / Messages)

struct PublicProfileView: View {
    let api: SportyAPI
    let profileId: String
    let fallbackName: String
    let openRound: (String) -> Void
    let openChat: (String, String) -> Void

    @State private var appState = SportyAppState.shared
    @State private var safety = SportySafetyStore.shared
    @State private var data: PublicProfileResponse?
    @State private var loading = true
    @State private var error: String?
    @State private var confirmBlock = false

    private var accent: Color { appState.effectiveAccent }
    private var displayName: String { data?.profile.name ?? fallbackName }
    @State private var updatingFollow = false
    @State private var showNamePrompt = false
    @State private var followName = ""
    @State private var followError: String?
    private var isFollowing: Bool { data?.stats?.isFollowing == true }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                HStack(spacing: 18) {
                    SportyAvatarView(name: displayName, tint: accent, size: 74)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(displayName)
                            .font(.title3.weight(.bold))
                        Text(data?.stats.map { "\($0.postCount) Beiträge · \($0.followerCount) Follower · \($0.followingCount) gefolgt" } ?? "Sporty Community")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                    Spacer()
                }
                .padding(.horizontal, SportySpacing.lg)

                if let stats = data?.stats, !stats.own, !appState.isDemoMode {
                    HStack(spacing: 10) {
                        SportyPrimaryButton(
                            title: isFollowing ? "Gefolgt" : "Folgen",
                            systemImage: isFollowing ? "checkmark" : "person.badge.plus",
                            tint: isFollowing ? SportyTheme.confirmed : accent,
                            busy: updatingFollow
                        ) {
                            if stats.needsProfile {
                                followName = appState.displayName
                                showNamePrompt = true
                            } else {
                                Task { await changeFollow() }
                            }
                        }
                        .accessibilityHint(isFollowing ? "Tippen, um zu entfolgen" : "Diesem Profil folgen")
                        SportySecondaryButton(title: "Nachricht", systemImage: "paperplane.fill", tint: .primary) {
                            openChat(profileId, displayName)
                        }
                    }
                    .padding(.horizontal, SportySpacing.lg)
                    .alert("Mit welchem Namen möchtest du folgen?", isPresented: $showNamePrompt) {
                        TextField("Öffentlicher Anzeigename", text: $followName)
                        Button("Abbrechen", role: .cancel) {}
                        Button("Folgen") { Task { await changeFollow(name: followName) } }
                            .disabled(followName.trimmingCharacters(in: .whitespacesAndNewlines).count < 2)
                    }
                    if let followError {
                        Text(followError).foregroundStyle(SportyTheme.danger).padding(.horizontal)
                    }
                }

                if let showcase = data?.profile.showcase, !showcase.isEmpty {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Bestätigte Trophäen")
                            .font(.subheadline.weight(.semibold))
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(showcase, id: \.self) { badge in
                                    Label(badge, systemImage: "trophy.fill")
                                        .font(.caption.weight(.semibold))
                                        .padding(.horizontal, 12)
                                        .padding(.vertical, 7)
                                        .foregroundStyle(Color(sportyHex: "#E3B848"))
                                        .background(SportyTheme.surface, in: .capsule)
                                }
                            }
                        }
                    }
                    .padding(.horizontal, SportySpacing.lg)
                }

                if let error {
                    RetryCard(message: error, tint: accent, retry: load)
                        .padding(.horizontal, SportySpacing.lg)
                } else if loading {
                    HStack {
                        Spacer()
                        ProgressView()
                        Spacer()
                    }
                    .padding(.vertical, 36)
                } else if let posts = data?.posts, !posts.isEmpty {
                    VStack(alignment: .leading, spacing: 10) {
                        Text("Beiträge")
                            .font(.subheadline.weight(.semibold))
                            .padding(.horizontal, SportySpacing.lg)

                        ForEach(posts) { post in
                            VStack(alignment: .leading, spacing: 6) {
                                HStack {
                                    Text(Sport.displayName(for: post.sport))
                                        .font(.caption.weight(.semibold))
                                        .foregroundStyle(Sport(rawValue: post.sport)?.tintColor ?? accent)
                                    Spacer()
                                    Text(post.createdAt.formatted(.relative(presentation: .named)))
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                }
                                if !post.text.isEmpty {
                                    Text(post.text)
                                        .font(.subheadline)
                                        .fixedSize(horizontal: false, vertical: true)
                                }
                                if let inv = post.round {
                                    Button {
                                        openRound(inv.id)
                                    } label: {
                                        Label("\(inv.title) · \(inv.venue)", systemImage: "calendar")
                                            .font(.caption.weight(.semibold))
                                            .foregroundStyle(accent)
                                    }
                                    .buttonStyle(.plain)
                                }
                            }
                            .padding(14)
                            .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: SportyRadius.md, style: .continuous))
                            .padding(.horizontal, SportySpacing.lg)
                        }
                    }
                } else {
                    ContentUnavailableView(
                        "Keine öffentlichen Beiträge",
                        systemImage: "rectangle.stack",
                        description: Text("Diese Person hat aktuell keine sichtbaren Beiträge.")
                    )
                    .padding(.top, 24)
                }
            }
            .padding(.top, 12)
            .padding(.bottom, 96)
        }
        .background(SportyTheme.background)
        .navigationTitle(displayName)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    Button(role: .destructive) {
                        confirmBlock = true
                    } label: {
                        Label("\(displayName) blockieren", systemImage: "hand.raised")
                    }
                } label: {
                    Image(systemName: "ellipsis")
                }
            }
        }
        .alert("\(displayName) blockieren?", isPresented: $confirmBlock) {
            Button("Abbrechen", role: .cancel) {}
            Button("Blockieren", role: .destructive) {
                safety.blockUser(id: profileId, name: displayName)
                Task {
                    if !appState.isDemoMode {
                        try? await api.setBlock(profileId: profileId, blocked: true)
                    }
                }
            }
        } message: {
            Text("Alle Beiträge und Kommentare dieser Person werden sofort ausgeblendet.")
        }
        .task { await load() }
    }

    private func changeFollow(name: String? = nil) async {
        guard !updatingFollow else { return }
        updatingFollow = true
        followError = nil
        defer { updatingFollow = false }
        do {
            if let name {
                let profile = try await api.saveCommunityProfile(name: name)
                appState.displayName = profile.name
            }
            data = try await api.setFollowing(id: profileId, following: !isFollowing)
            appState.communityRevision += 1
            SportyHaptics.selection()
        } catch {
            followError = error.localizedDescription
        }
    }

    private func load() async {
        loading = true
        error = nil
        defer { loading = false }
        if appState.isDemoMode || profileId.hasPrefix("demo-") {
            let demoPosts = DemoDataProvider.posts(for: nil).filter { $0.authorId == profileId }
            data = PublicProfileResponse(
                profile: PublicProfileData(id: profileId, name: fallbackName, showcase: ["Erste Spielrunde"]),
                posts: demoPosts
            )
            return
        }
        do {
            data = try await api.publicProfile(id: profileId)
        } catch {
            self.error = error.localizedDescription
        }
    }
}

// MARK: - Edit Profile Sheet

struct EditProfileSheet: View {
    let api: SportyAPI
    let accent: Color
    let onSaved: (CommunityViewer?) -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var appState = SportyAppState.shared
    @State private var name = ""
    @State private var username = ""
    @State private var city = "Berlin"
    @State private var bio = ""
    @State private var sports: Set<Sport> = [.tennis, .bjj]
    @State private var levels: [String: String] = [:]
    @State private var busy = false
    @State private var error: String?

    private let supportedCities = ["Berlin", "London", "Paris", "Barcelona", "New York", "São Paulo", "Tokyo"]

    var body: some View {
        NavigationStack {
            Form {
                Section("Identität") {
                    TextField("Anzeigename", text: $name)
                    TextField("Benutzername (z. B. willem.berlin)", text: $username)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    Picker("Stadt", selection: $city) {
                        ForEach(supportedCities, id: \.self) { Text($0).tag($0) }
                    }
                    TextField("Kurze Bio (Sportarten, Spielstil, Bezirk …)", text: $bio, axis: .vertical)
                        .lineLimit(2...4)
                }

                Section("Deine Sportarten & Niveaus") {
                    ForEach(Sport.allCases) { sport in
                        let enabled = sports.contains(sport)
                        VStack(alignment: .leading, spacing: 6) {
                            Toggle(isOn: Binding(
                                get: { enabled },
                                set: { isOn in
                                    if isOn { sports.insert(sport) }
                                    else if sports.count > 1 { sports.remove(sport) }
                                }
                            )) {
                                Label(sport.title, systemImage: sport.symbolName)
                            }
                            .tint(sport.tintColor)

                            if enabled {
                                TextField(sport.levelPlaceholder, text: Binding(
                                    get: { levels[sport.rawValue] ?? "" },
                                    set: { levels[sport.rawValue] = $0 }
                                ))
                                .font(.footnote)
                                .foregroundStyle(.secondary)
                            }
                        }
                    }
                }

                if let error {
                    Section {
                        Text(error).foregroundStyle(SportyTheme.danger)
                    }
                }

                Section {
                    SportyPrimaryButton(title: busy ? "Wird gespeichert …" : "Profil speichern", tint: accent, busy: busy) {
                        Task { await save() }
                    }
                    .listRowInsets(EdgeInsets(top: 6, leading: 0, bottom: 6, trailing: 0))
                    .listRowBackground(Color.clear)
                }
            }
            .navigationTitle("Profil bearbeiten")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button { dismiss() } label: { Image(systemName: "xmark") }
                }
            }
            .onAppear {
                name = appState.displayName
                username = appState.username
                city = appState.city
                bio = appState.bio
                sports = Set(appState.favoriteSports)
                levels = appState.sportLevels
            }
        }
    }

    private func save() async {
        busy = true
        error = nil
        defer { busy = false }

        let editedName = name.trimmingCharacters(in: .whitespacesAndNewlines)
        var savedViewer: CommunityViewer?
        if !appState.isDemoMode && editedName.count >= 2 {
            do {
                savedViewer = try await api.saveCommunityProfile(name: editedName)
            } catch {
                self.error = error.localizedDescription
                return
            }
        }
        appState.displayName = savedViewer?.name ?? editedName
        appState.username = username.trimmingCharacters(in: .whitespacesAndNewlines)
        appState.city = city
        appState.bio = bio.trimmingCharacters(in: .whitespacesAndNewlines)
        appState.favoriteSports = Sport.allCases.filter { sports.contains($0) }
        appState.sportLevels = levels

        SportyHaptics.notify(.success)
        onSaved(savedViewer)
        dismiss()
    }
}

// MARK: - Add Training Entry Sheet (Complementary Activity Log)

private struct AddTrainingEntrySheet: View {
    let accent: Color
    @Environment(\.dismiss) private var dismiss
    @State private var appState = SportyAppState.shared
    @State private var sport: Sport = .tennis
    @State private var kind: TrainingKind = .training
    @State private var title = ""
    @State private var duration = 60
    @State private var date = Date()
    @State private var completed = true
    @State private var notes = ""

    var body: some View {
        NavigationStack {
            Form {
                Section("Einheit") {
                    Picker("Sportart", selection: $sport) {
                        ForEach(Sport.allCases) { s in Label(s.title, systemImage: s.symbolName).tag(s) }
                    }
                    Picker("Art", selection: $kind) {
                        ForEach(TrainingKind.allCases) { k in Label(k.title, systemImage: k.icon).tag(k) }
                    }
                    TextField("Titel (z. B. Aufschlag-Session / 8 km Tempo)", text: $title)
                    DatePicker("Datum", selection: $date, displayedComponents: [.date, .hourAndMinute])
                    Stepper("\(duration) Minuten", value: $duration, in: 10...240, step: 10)
                    Toggle("Bereits abgeschlossen", isOn: $completed).tint(accent)
                    TextField("Notizen (optional)", text: $notes, axis: .vertical).lineLimit(2...4)
                }

                Section {
                    SportyPrimaryButton(title: "Aktivität speichern", tint: accent) {
                        let resolved = title.trimmingCharacters(in: .whitespacesAndNewlines)
                        let entry = TrainingLogEntry(
                            id: UUID().uuidString.lowercased(),
                            sport: sport,
                            kind: kind,
                            title: resolved.isEmpty ? "\(sport.shortTitle) · \(kind.title)" : resolved,
                            date: date,
                            durationMinutes: duration,
                            completed: completed,
                            notes: notes
                        )
                        appState.addTrainingEntry(entry)
                        SportyHaptics.notify(.success)
                        dismiss()
                    }
                    .listRowInsets(EdgeInsets(top: 6, leading: 0, bottom: 6, trailing: 0))
                    .listRowBackground(Color.clear)
                }
            }
            .navigationTitle("Aktivität eintragen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button { dismiss() } label: { Image(systemName: "xmark") }
                }
            }
            .onAppear {
                if let first = appState.activeSport ?? appState.favoriteSports.first {
                    sport = first
                }
            }
        }
    }
}

// MARK: - Native 3D SceneKit PBR Trophy Showcase (Personal Milestones + Historical Catalog 2000–2026)

struct TrophyShowcaseView: View {
    let api: SportyAPI
    let accent: Color

    private enum ShowcaseSection: String, CaseIterable {
        case personal = "Meine Erfolge"
        case historical = "Katalog 2000–2026"
    }

    @State private var appState = SportyAppState.shared
    @State private var section: ShowcaseSection = .personal
    @State private var selectedShape = "host-trophy"
    @State private var selectedFinish: TrophyMaterialFinish = .gold
    @State private var stageTitle = "Gastgeber-Pokal"
    @State private var stageSubtitle = "Vorschau · Zum Drehen wischen"
    @State private var fullStage = false
    @State private var catalogSport: Sport = .tennis
    @State private var selectedCompetitionId: String?
    @State private var selectedYear: Int = 2026
    @State private var serverClaimsCount = 0

    private var milestones: [UserMilestone] { appState.evaluateMilestones() }

    private var sportCompetitions: [HistoricalCompetition] {
        SportySharedCatalog.historicalTrophies.filter { $0.sport == catalogSport.rawValue }
    }

    private var activeCompetition: HistoricalCompetition? {
        sportCompetitions.first(where: { $0.id == selectedCompetitionId }) ?? sportCompetitions.first
    }

    private var activeEdition: HistoricalEdition? {
        activeCompetition?.editions.first(where: { $0.year == selectedYear }) ?? activeCompetition?.editions.last
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                // Interactive Native 3D PBR Stage (SceneKit)
                VStack(spacing: 12) {
                    Trophy3DStageView(shape: selectedShape, finish: selectedFinish)
                        .frame(height: 270)
                        .clipShape(RoundedRectangle(cornerRadius: SportyRadius.xl, style: .continuous))
                        .overlay(alignment: .topTrailing) {
                            Button { fullStage = true } label: {
                                Image(systemName: "arrow.up.left.and.arrow.down.right")
                                    .foregroundStyle(.white).frame(width: 44, height: 44)
                                    .background(.black.opacity(0.35), in: Circle())
                            }
                            .accessibilityLabel("Trophäe vergrößern")
                            .padding(10)
                        }
                        .accessibilityLabel("\(stageTitle), interaktives 3D-Modell in \(selectedFinish.title)")

                    VStack(spacing: 3) {
                        Text(stageTitle)
                            .font(.headline)
                        Text(stageSubtitle)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }

                    // 6 PBR Material Finishes
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(TrophyMaterialFinish.allCases) { finish in
                                Button {
                                    SportyHaptics.selection()
                                    selectedFinish = finish
                                } label: {
                                    Text(finish.title)
                                        .font(.caption.weight(.semibold))
                                        .padding(.horizontal, 11)
                                        .padding(.vertical, 6)
                                        .foregroundStyle(selectedFinish == finish ? .white : .primary)
                                        .background(selectedFinish == finish ? accent : SportyTheme.surfaceElevated, in: .capsule)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                }
                .padding(14)
                .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: SportyRadius.xl, style: .continuous))
                .padding(.horizontal, SportySpacing.lg)

                // Section Picker
                Picker("Bereich", selection: $section) {
                    ForEach(ShowcaseSection.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)
                .padding(.horizontal, SportySpacing.lg)

                if section == .personal {
                    personalMilestonesView
                } else {
                    historicalCatalogView
                }

            }
            .padding(.top, 8)
        }
        .background(SportyTheme.background)
        .navigationTitle("Trophäenvitrine")
        .fullScreenCover(isPresented: $fullStage) {
            ZStack {
                Color.black.ignoresSafeArea()
                Trophy3DStageView(shape: selectedShape, finish: selectedFinish)
                    .aspectRatio(1, contentMode: .fit)
                VStack {
                    HStack {
                        Spacer()
                        Button { fullStage = false } label: {
                            Image(systemName: "xmark").frame(width: 44, height: 44).sportyGlassCircle()
                        }.accessibilityLabel("Schließen")
                    }
                    Spacer()
                    Text(stageTitle).font(.headline)
                    Text("Zum Drehen wischen · Mit zwei Fingern zoomen").font(.caption)
                }
                .foregroundStyle(.white)
                .padding()
            }
        }
        .onChange(of: section) { _, section in
            if section == .historical, let competition = activeCompetition {
                applyCompetitionToStage(competition)
            } else if let item = milestones.first(where: { $0.unlocked }) ?? milestones.first {
                selectedShape = item.shape
                selectedFinish = item.finish
                stageTitle = item.title
                stageSubtitle = item.unlocked ? item.subtitle : item.unlockHint
            }
        }
        .navigationBarTitleDisplayMode(.inline)
        .task {
            if let overview = try? await api.achievementsOverview() {
                serverClaimsCount = overview.claims.filter { $0.status == "approved" }.count
            }
        }
    }

    private var personalMilestonesView: some View {
        VStack(alignment: .leading, spacing: 12) {
            if serverClaimsCount > 0 {
                Label("\(serverClaimsCount) offiziell bestätigte Konto-Trophäen aktiv", systemImage: "checkmark.seal.fill")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(SportyTheme.confirmed)
                    .padding(.horizontal, SportySpacing.lg)
            }

            ForEach(milestones) { item in
                let pinned = appState.pinnedTrophyIds.contains(item.id)
                Button {
                    SportyHaptics.selection()
                    selectedShape = item.shape
                    selectedFinish = item.finish
                    stageTitle = item.title
                    stageSubtitle = item.unlocked ? "Freigeschaltet · \(item.subtitle)" : "Fortschritt \(item.current)/\(item.target) · \(item.unlockHint)"
                } label: {
                    VStack(alignment: .leading, spacing: 8) {
                        HStack(spacing: 10) {
                            Image(systemName: item.category == "certificate" ? "doc.richtext.fill" : item.category == "trophy" ? "trophy.fill" : "medal.fill")
                                .font(.title3)
                                .foregroundStyle(item.unlocked ? Color(sportyHex: "#E3B848") : .secondary)
                                .frame(width: 36, height: 36)
                                .background((item.unlocked ? Color(sportyHex: "#E3B848") : Color.secondary).opacity(0.14), in: RoundedRectangle(cornerRadius: 10, style: .continuous))

                            VStack(alignment: .leading, spacing: 2) {
                                Text(item.title)
                                    .font(.subheadline.weight(.semibold))
                                    .foregroundStyle(.primary)
                                Text(item.subtitle)
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                            Spacer()
                            if item.unlocked {
                                Button {
                                    SportyHaptics.impact(.light)
                                    appState.togglePinnedTrophy(id: item.id)
                                } label: {
                                    Image(systemName: pinned ? "pin.fill" : "pin")
                                        .font(.caption.weight(.semibold))
                                        .foregroundStyle(pinned ? accent : .secondary)
                                        .frame(width: 34, height: 34)
                                }
                                .buttonStyle(.plain)
                                .accessibilityLabel(pinned ? "Aus Profil lösen" : "Im Profil ausstellen")
                            } else {
                                Image(systemName: "lock.fill")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                        }

                        ProgressView(value: item.progressRatio)
                            .tint(item.unlocked ? SportyTheme.confirmed : accent)

                        HStack {
                            Text(item.unlocked ? "Freigeschaltet" : item.unlockHint)
                                .font(.caption2)
                                .foregroundStyle(item.unlocked ? SportyTheme.confirmed : .secondary)
                            Spacer()
                            Text("\(item.current)/\(item.target)")
                                .font(.caption2.weight(.semibold).monospacedDigit())
                                .foregroundStyle(.secondary)
                        }
                    }
                    .padding(14)
                    .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: SportyRadius.lg, style: .continuous))
                }
                .buttonStyle(.plain)
                .padding(.horizontal, SportySpacing.lg)
            }
        }
    }

    private var historicalCatalogView: some View {
        VStack(alignment: .leading, spacing: 14) {
            // Sport Filter
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(Sport.allCases) { sport in
                        Button {
                            SportyHaptics.selection()
                            catalogSport = sport
                            selectedCompetitionId = nil
                            if let comp = SportySharedCatalog.historicalTrophies.first(where: { $0.sport == sport.rawValue }) {
                                applyCompetitionToStage(comp)
                            }
                        } label: {
                            Label(sport.shortTitle, systemImage: sport.symbolName)
                                .font(.caption.weight(.semibold))
                                .padding(.horizontal, 12)
                                .padding(.vertical, 7)
                                .foregroundStyle(catalogSport == sport ? .white : .primary)
                                .background(catalogSport == sport ? sport.tintColor : SportyTheme.surface, in: .capsule)
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal, SportySpacing.lg)
            }

            // Competition Chips
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(sportCompetitions) { comp in
                        let isSel = activeCompetition?.id == comp.id
                        Button {
                            SportyHaptics.selection()
                            selectedCompetitionId = comp.id
                            applyCompetitionToStage(comp)
                        } label: {
                            Text("\(comp.title) · \(comp.division)")
                                .font(.caption.weight(.semibold))
                                .padding(.horizontal, 12)
                                .padding(.vertical, 8)
                                .foregroundStyle(isSel ? .white : .primary)
                                .background(isSel ? catalogSport.tintColor : SportyTheme.surface, in: .capsule)
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal, SportySpacing.lg)
            }

            if let comp = activeCompetition {
                VStack(alignment: .leading, spacing: 12) {
                    HStack {
                        Text("Jahrgang")
                            .font(.subheadline.weight(.semibold))
                        Spacer()
                        Picker("Jahr", selection: $selectedYear) {
                            ForEach(comp.editions.reversed()) { ed in
                                Text("\(ed.year)").tag(ed.year)
                            }
                        }
                        .pickerStyle(.menu)
                        .tint(catalogSport.tintColor)
                    }

                    if let ed = activeEdition {
                        VStack(alignment: .leading, spacing: 6) {
                            Text(comp.original)
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(.secondary)
                            if ed.status == "awarded", let winner = ed.winner {
                                Text(winner)
                                    .font(.title3.weight(.bold))
                                if let detail = ed.detail, !detail.isEmpty {
                                    Text(detail)
                                        .font(.subheadline)
                                        .foregroundStyle(.secondary)
                                }
                            } else {
                                Text(ed.status == "cancelled" ? "Abgesagt (\(ed.year))" : ed.status == "no-edition" ? "Keine Austragung (\(ed.year))" : "Ausstehend (\(ed.year))")
                                    .font(.headline)
                                    .foregroundStyle(.secondary)
                                if let note = ed.note {
                                    Text(note)
                                        .font(.footnote)
                                        .foregroundStyle(.secondary)
                                }
                            }
                            if let url = ed.referenceURL {
                                Link(destination: url) {
                                    Label("Offizielle Quelle: \(ed.source)", systemImage: "arrow.up.right.square")
                                        .font(.caption.weight(.semibold))
                                        .foregroundStyle(catalogSport.tintColor)
                                }
                                .padding(.top, 4)
                            }
                            Text("Katalog-Referenz · Verleiht keine Trophäe ohne verifizierten Beleg.")
                                .font(.caption2)
                                .foregroundStyle(.secondary)
                        }
                    }
                }
                .padding(16)
                .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: SportyRadius.lg, style: .continuous))
                .padding(.horizontal, SportySpacing.lg)
                .onChange(of: selectedYear) { _, _ in
                    applyCompetitionToStage(comp)
                }
            }
        }
    }

    private func applyCompetitionToStage(_ comp: HistoricalCompetition) {
        if !comp.editions.contains(where: { $0.year == selectedYear }),
           let latest = comp.editions.map({ $0.year }).max() { selectedYear = latest }
        selectedShape = comp.shape
        selectedFinish = comp.defaultFinish
        stageTitle = "\(comp.original) (\(selectedYear))"
        stageSubtitle = "\(comp.title) · \(comp.division) · \(comp.source)"
    }
}

// MARK: - SceneKit PBR 3D Trophy Renderer (Chrome, Sterling Silver, Gold, Bronze, Brushed Metal, Malachite)

struct Trophy3DStageView: UIViewRepresentable {
    let shape: String
    let finish: TrophyMaterialFinish
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func makeUIView(context: Context) -> SCNView {
        let view = SCNView()
        view.backgroundColor = UIColor(red: 0.07, green: 0.08, blue: 0.11, alpha: 1.0)
        view.allowsCameraControl = true
        view.autoenablesDefaultLighting = false
        view.antialiasingMode = .multisampling4X
        view.scene = buildScene(shape: shape, finish: finish, reduceMotion: reduceMotion)
        return view
    }

    func updateUIView(_ uiView: SCNView, context: Context) {
        guard uiView.scene?.rootNode.name != sceneID else { return }
        uiView.scene = buildScene(shape: shape, finish: finish, reduceMotion: reduceMotion)
    }

    private var sceneID: String { "\(shape)-\(finish.rawValue)-\(reduceMotion)" }

    private func buildScene(shape: String, finish: TrophyMaterialFinish, reduceMotion: Bool) -> SCNScene {
        let scene = SCNScene()
        scene.rootNode.name = sceneID
        scene.lightingEnvironment.contents = Self.studioEnvironmentImage()
        scene.lightingEnvironment.intensity = 1.45

        // Camera
        let cameraNode = SCNNode()
        cameraNode.camera = SCNCamera()
        cameraNode.camera?.fieldOfView = 36
        cameraNode.position = SCNVector3(0, 0, 5.1)
        scene.rootNode.addChildNode(cameraNode)

        // 3-Point Studio Lighting
        let keyLight = SCNNode()
        keyLight.light = SCNLight()
        keyLight.light?.type = .directional
        keyLight.light?.intensity = 1200
        keyLight.light?.color = UIColor(red: 1.0, green: 0.98, blue: 0.94, alpha: 1)
        keyLight.eulerAngles = SCNVector3(-Float.pi / 4, Float.pi / 5, 0)
        scene.rootNode.addChildNode(keyLight)

        let rimLight = SCNNode()
        rimLight.light = SCNLight()
        rimLight.light?.type = .omni
        rimLight.light?.intensity = 700
        rimLight.light?.color = UIColor(red: 0.75, green: 0.85, blue: 1.0, alpha: 1)
        rimLight.position = SCNVector3(-2.6, 2.2, -2.0)
        scene.rootNode.addChildNode(rimLight)

        let material = pbrMaterial(for: finish)
        let darkBaseMat = SCNMaterial()
        darkBaseMat.lightingModel = .physicallyBased
        darkBaseMat.diffuse.contents = UIColor(red: 0.08, green: 0.09, blue: 0.11, alpha: 1)
        darkBaseMat.metalness.contents = 0.25
        darkBaseMat.roughness.contents = 0.28

        let root = SCNNode()
        if shape.contains("medal") {
            let disc = SCNCylinder(radius: 0.95, height: 0.16)
            disc.radialSegmentCount = 64
            disc.materials = [material]
            let discNode = SCNNode(geometry: disc)
            discNode.eulerAngles = SCNVector3(Float.pi / 2, 0, 0)
            discNode.position = SCNVector3(0, 0.15, 0)
            root.addChildNode(discNode)

            let ring = SCNTorus(ringRadius: 0.95, pipeRadius: 0.08)
            ring.materials = [material]
            let ringNode = SCNNode(geometry: ring)
            ringNode.eulerAngles = SCNVector3(Float.pi / 2, 0, 0)
            ringNode.position = SCNVector3(0, 0.15, 0)
            root.addChildNode(ringNode)

            let bail = SCNTorus(ringRadius: 0.18, pipeRadius: 0.04)
            bail.materials = [material]
            let bailNode = SCNNode(geometry: bail)
            bailNode.position = SCNVector3(0, 1.16, 0)
            root.addChildNode(bailNode)
        } else if shape == "certificate" {
            let frame = SCNBox(width: 2.1, height: 1.5, length: 0.09, chamferRadius: 0.04)
            frame.materials = [material]
            let frameNode = SCNNode(geometry: frame)
            frameNode.position = SCNVector3(0, 0.2, 0)
            root.addChildNode(frameNode)

            let plate = SCNBox(width: 1.82, height: 1.24, length: 0.1, chamferRadius: 0.02)
            plate.materials = [darkBaseMat]
            let plateNode = SCNNode(geometry: plate)
            plateNode.position = SCNVector3(0, 0.2, 0.01)
            root.addChildNode(plateNode)

            let seal = SCNCylinder(radius: 0.22, height: 0.05)
            seal.materials = [material]
            let sealNode = SCNNode(geometry: seal)
            sealNode.eulerAngles = SCNVector3(Float.pi / 2, 0, 0)
            sealNode.position = SCNVector3(0.52, -0.18, 0.07)
            root.addChildNode(sealNode)
        } else if shape == "wimbledon-women" || shape == "meisterschale" || shape == "shield" {
            let platter = SCNCylinder(radius: 1.05, height: 0.12)
            platter.radialSegmentCount = 64
            platter.materials = [material]
            let pNode = SCNNode(geometry: platter)
            pNode.eulerAngles = SCNVector3(Float.pi / 2.2, 0, 0)
            pNode.position = SCNVector3(0, 0.25, 0)
            root.addChildNode(pNode)

            let innerRim = SCNTorus(ringRadius: 0.76, pipeRadius: 0.045)
            innerRim.materials = [material]
            let rNode = SCNNode(geometry: innerRim)
            rNode.eulerAngles = SCNVector3(Float.pi / 2.2, 0, 0)
            rNode.position = SCNVector3(0, 0.27, 0.05)
            root.addChildNode(rNode)
        } else {
            // Iconic Championship Cup / Chalice (Pedestal + Stem + Sculpted Bowl + Handles / Sphere)
            let plinth = SCNCylinder(radius: 0.62, height: 0.34)
            plinth.materials = [darkBaseMat]
            let plinthNode = SCNNode(geometry: plinth)
            plinthNode.position = SCNVector3(0, -0.95, 0)
            root.addChildNode(plinthNode)

            let collar = SCNCylinder(radius: 0.42, height: 0.12)
            collar.materials = [material]
            let collarNode = SCNNode(geometry: collar)
            collarNode.position = SCNVector3(0, -0.72, 0)
            root.addChildNode(collarNode)

            func mount(_ geometry: SCNGeometry, _ x: Float, _ y: Float, _ z: Float,
                       _ finish: SCNMaterial, tilt: Float = 0) {
                geometry.materials = [finish]
                let node = SCNNode(geometry: geometry)
                node.position = SCNVector3(x, y, z)
                node.eulerAngles.z = tilt
                root.addChildNode(node)
            }

            if shape == "larry-obrien" {
                // Tilted net under an offset, seamed basketball.
                mount(SCNCone(topRadius: 0.38, bottomRadius: 0.22, height: 0.96), -0.07, -0.23, 0, material, tilt: 0.16)
                mount(SCNTorus(ringRadius: 0.41, pipeRadius: 0.037), -0.15, 0.23, 0, material, tilt: 0.16)
                mount(SCNSphere(radius: 0.51), 0.2, 0.7, 0, material)
                for angle: Float in [0, .pi / 3, -.pi / 3] {
                    let seam = SCNNode(geometry: SCNTorus(ringRadius: 0.51, pipeRadius: 0.009))
                    seam.geometry?.materials = [darkBaseMat]
                    seam.eulerAngles = SCNVector3(angle, 0, 0.35)
                    seam.position = SCNVector3(0.2, 0.7, 0)
                    root.addChildNode(seam)
                }
            } else if shape == "world-cup" {
                let stone = pbrMaterial(for: .malachite)
                plinth.materials = [material]
                for y: Float in [-1.04, -0.88] {
                    mount(SCNCylinder(radius: plinth.radius + 0.006, height: 0.065), 0, y, 0, stone)
                }
                mount(SCNCone(topRadius: 0.15, bottomRadius: 0.41, height: 0.48), 0, -0.43, 0, material)
                for side: Float in [-1, 1] {
                    mount(SCNCapsule(capRadius: 0.13, height: 0.95), side * 0.17, 0.01, 0, material, tilt: -side * 0.44)
                    mount(SCNSphere(radius: 0.115), side * 0.28, 0.20, side * 0.17, material)
                    mount(SCNCapsule(capRadius: 0.065, height: 0.64), side * 0.42, 0.43, 0, material, tilt: -side * 0.5)
                }
                mount(SCNSphere(radius: 0.47), 0, 0.7, 0, material)
            } else {
                mount(SCNCylinder(radius: 0.15, height: 0.66), 0, -0.35, 0, material)
                if shape == "wimbledon-men" {
                    mount(SCNCone(topRadius: 0.14, bottomRadius: 0.7, height: 0.16), 0, 1.08, 0, material)
                    mount(SCNSphere(radius: 0.12), 0, 1.23, 0, material)
                    for angle: Float in [-0.48, 0, 0.48] {
                        mount(SCNCone(topRadius: 0, bottomRadius: 0.038, height: 0.13), -angle * 0.09, 1.36, 0, material, tilt: angle)
                    }
                }
                let bowl = SCNCone(topRadius: 0.72, bottomRadius: 0.26, height: 1.05)
                bowl.radialSegmentCount = 56
                bowl.materials = [material]
                let bowlNode = SCNNode(geometry: bowl)
                bowlNode.position = SCNVector3(0, 0.48, 0)
                root.addChildNode(bowlNode)

                let rim = SCNTorus(ringRadius: 0.72, pipeRadius: 0.055)
                rim.materials = [material]
                let rimNode = SCNNode(geometry: rim)
                rimNode.position = SCNVector3(0, 1.0, 0)
                root.addChildNode(rimNode)

                for side in [-1.0 as Float, 1.0 as Float] {
                    let handle = SCNTorus(ringRadius: 0.34, pipeRadius: 0.05)
                    handle.materials = [material]
                    let hNode = SCNNode(geometry: handle)
                    hNode.eulerAngles = SCNVector3(Float.pi / 2, 0, 0)
                    if shape == "ucl" { hNode.scale = SCNVector3(0.86, 1.68, 1) }
                    hNode.position = SCNVector3(side * 0.66, shape == "ucl" ? 0.77 : 0.56, 0)
                    root.addChildNode(hNode)
                }
            }
        }

        if !reduceMotion {
            let spin = SCNAction.repeatForever(SCNAction.rotateBy(x: 0, y: CGFloat.pi * 2, z: 0, duration: 14))
            root.runAction(spin)
        }
        scene.rootNode.addChildNode(root)
        return scene
    }

    private func pbrMaterial(for finish: TrophyMaterialFinish) -> SCNMaterial {
        let mat = SCNMaterial()
        mat.lightingModel = .physicallyBased
        switch finish {
        case .chrome:
            mat.diffuse.contents = UIColor(red: 0.90, green: 0.92, blue: 0.95, alpha: 1)
            mat.metalness.contents = 1.0
            mat.roughness.contents = 0.07
        case .sterlingSilver:
            mat.diffuse.contents = UIColor(red: 0.85, green: 0.86, blue: 0.88, alpha: 1)
            mat.metalness.contents = 0.95
            mat.roughness.contents = 0.16
        case .gold:
            mat.diffuse.contents = UIColor(red: 0.92, green: 0.76, blue: 0.34, alpha: 1)
            mat.metalness.contents = 0.98
            mat.roughness.contents = 0.14
        case .bronze:
            mat.diffuse.contents = UIColor(red: 0.74, green: 0.48, blue: 0.28, alpha: 1)
            mat.metalness.contents = 0.92
            mat.roughness.contents = 0.24
        case .brushedMetal:
            mat.diffuse.contents = UIColor(red: 0.72, green: 0.75, blue: 0.80, alpha: 1)
            mat.metalness.contents = 0.88
            mat.roughness.contents = 0.36
        case .malachite:
            mat.diffuse.contents = UIColor(red: 0.09, green: 0.45, blue: 0.31, alpha: 1)
            mat.metalness.contents = 0.35
            mat.roughness.contents = 0.15
        }
        return mat
    }

    private static func studioEnvironmentImage() -> UIImage {
        let size = CGSize(width: 256, height: 128)
        let renderer = UIGraphicsImageRenderer(size: size)
        return renderer.image { ctx in
            let cg = ctx.cgContext
            let colors = [
                UIColor(red: 0.95, green: 0.96, blue: 1.0, alpha: 1).cgColor,
                UIColor(red: 0.18, green: 0.20, blue: 0.26, alpha: 1).cgColor,
                UIColor(red: 0.06, green: 0.07, blue: 0.09, alpha: 1).cgColor,
            ] as CFArray
            if let grad = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors, locations: [0.0, 0.45, 1.0]) {
                cg.drawLinearGradient(grad, start: .zero, end: CGPoint(x: 0, y: size.height), options: [])
            }
            // Studio softbox highlights for crisp metallic reflections
            cg.setFillColor(UIColor.white.withAlphaComponent(0.85).cgColor)
            cg.fill(CGRect(x: 24, y: 12, width: 64, height: 22))
            cg.fill(CGRect(x: 156, y: 20, width: 70, height: 16))
        }
    }
}
