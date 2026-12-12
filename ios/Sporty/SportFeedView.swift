import PhotosUI
import SwiftUI
import UIKit

struct SportFeedView: View {
    let api: SportyAPI
    @Binding var selectedSport: Sport?
    let openRound: (String) -> Void
    let openSafetyInfo: () -> Void
    let openSportSwitcher: () -> Void
    let openMessages: () -> Void
    let openPublicProfile: (String, String) -> Void

    @State private var appState = SportyAppState.shared
    @State private var safety = SportySafetyStore.shared
    @State private var posts: [Post]?
    @State private var viewer: CommunityViewer?
    @State private var error: String?
    @State private var safetyNotice: String?

    @State private var commentsPost: Post?
    @State private var pendingLikePost: Post?
    @State private var reportingPost: Post?
    @State private var blockingTarget: BlockedProfile?
    @State private var deletingPost: Post?
    @State private var lightboxURL: URL?
    @State private var showComposer = false
    @State private var showTeamPicker = false

    @State private var namePromptInput = ""
    @State private var namePromptError: String?
    @State private var savingName = false
    @State private var likeBusyId: String?

    // Smooth auto-hide top header on scroll down, return on scroll up
    @State private var headerVisible = true
    @State private var lastScrollY: CGFloat = 0

    private var accent: Color { appState.effectiveAccent }

    private var visiblePosts: [Post]? {
        posts?.filter { safety.isPostVisible($0) }
    }

    var body: some View {
        ZStack(alignment: .top) {
            ScrollView {
                LazyVStack(spacing: 0) {
                    // Header spacer so content starts cleanly below floating top bar
                    Color.clear.frame(height: 54)

                    if appState.isDemoMode {
                        demoBanner
                            .padding(.horizontal, SportySpacing.lg)
                            .padding(.bottom, SportySpacing.sm)
                    }

                    // Sport World Header or quick sport strip
                    sportContextHeader
                        .padding(.bottom, SportySpacing.sm)

                    if let safetyNotice {
                        noticeBanner(safetyNotice)
                            .padding(.horizontal, SportySpacing.lg)
                            .padding(.bottom, SportySpacing.md)
                    }

                    if let error {
                        RetryCard(message: error, tint: accent, retry: load)
                            .padding(.horizontal, SportySpacing.lg)
                            .padding(.vertical, SportySpacing.md)
                    }

                    if let visiblePosts {
                        if visiblePosts.isEmpty {
                            emptyFeedView
                                .padding(.horizontal, SportySpacing.xl)
                                .padding(.top, 48)
                        } else {
                            ForEach(visiblePosts) { post in
                                FeedPostCard(
                                    post: post,
                                    baseURL: api.baseURL,
                                    accent: accent,
                                    isSaved: appState.savedPostIds.contains(post.id),
                                    likeBusy: likeBusyId == post.id,
                                    onLike: { handleLikeTap(post) },
                                    onDoubleTapLike: { handleDoubleTapLike(post) },
                                    onComments: { commentsPost = post },
                                    onToggleSave: {
                                        SportyHaptics.selection()
                                        appState.toggleSaved(postId: post.id)
                                    },
                                    onOpenAuthor: {
                                        guard !post.authorId.isEmpty else { return }
                                        openPublicProfile(post.authorId, post.author)
                                    },
                                    onOpenMedia: { url in lightboxURL = url },
                                    onReport: { reportingPost = post },
                                    onBlock: {
                                        if !post.authorId.isEmpty {
                                            blockingTarget = BlockedProfile(id: post.authorId, name: post.author)
                                        }
                                    },
                                    onDelete: { deletingPost = post },
                                    onOpenRound: openRound
                                )
                                Divider()
                                    .overlay(SportyTheme.hairline)
                            }
                        }
                    } else if error == nil {
                        VStack(spacing: 12) {
                            ProgressView()
                            Text("Beiträge werden geladen …")
                                .font(.footnote)
                                .foregroundStyle(.secondary)
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 64)
                    }

                    // Generous clearance above floating 5-tab bar
                    Color.clear.frame(height: 96)
                }
            }
            .onScrollGeometryChange(for: CGFloat.self) { geo in
                geo.contentOffset.y
            } action: { oldValue, newValue in
                let delta = newValue - oldValue
                if newValue <= 18 {
                    if !headerVisible {
                        withAnimation(.easeOut(duration: 0.22)) { headerVisible = true }
                    }
                } else if delta > 14 && headerVisible && newValue > 70 {
                    withAnimation(.easeOut(duration: 0.22)) { headerVisible = false }
                } else if delta < -10 && !headerVisible {
                    withAnimation(.easeOut(duration: 0.22)) { headerVisible = true }
                }
                lastScrollY = newValue
            }
            .refreshable { await load() }
            .background(SportyTheme.background)

            // Auto-hiding top navigation header (Instagram-inspired)
            feedTopBar
                .offset(y: headerVisible ? 0 : -68)
                .opacity(headerVisible ? 1 : 0)
                .animation(.easeOut(duration: 0.22), value: headerVisible)
        }
        .toolbar(.hidden, for: .navigationBar)
        .task(id: "\(selectedSport?.rawValue ?? "all")-\(appState.isDemoMode)") {
            error = nil
            await load()
        }
        .sheet(isPresented: $showComposer) {
            CreatePostSheet(
                api: api,
                defaultSport: selectedSport ?? appState.favoriteSports.first ?? .tennis,
                initialViewer: viewer,
                accent: accent,
                onCreated: { newPost, savedViewer in
                    if let savedViewer { viewer = savedViewer }
                    var current = posts ?? []
                    current.insert(newPost, at: 0)
                    posts = current
                    appState.publishedPostsCount += 1
                    SportyHaptics.notify(.success)
                },
                onOpenSafetyInfo: openSafetyInfo
            )
            .tint(accent)
        }
        .sheet(item: $commentsPost) { post in
            CommentsSheetView(
                api: api,
                post: post,
                initialViewer: viewer,
                accent: accent,
                onViewerSaved: { saved in viewer = saved },
                onCountChange: { count in updateCommentCount(postId: post.id, count: count) },
                onOpenAuthor: { id, name in
                    commentsPost = nil
                    Task { @MainActor in
                        try? await Task.sleep(for: .milliseconds(250))
                        openPublicProfile(id, name)
                    }
                },
                onOpenSafetyInfo: {
                    commentsPost = nil
                    Task { @MainActor in
                        try? await Task.sleep(for: .milliseconds(280))
                        openSafetyInfo()
                    }
                }
            )
            .tint(accent)
            .presentationDetents([.medium, .large])
            .presentationDragIndicator(.visible)
        }
        .sheet(item: $pendingLikePost) { post in
            DisplayNameSheet(
                title: "Anzeigename festlegen",
                subtitle: "Einmalig nötig, damit dein Like und deine Kommentare dir zugeordnet werden können.",
                buttonTitle: "Speichern & liken",
                accent: accent,
                name: $namePromptInput,
                error: namePromptError,
                busy: savingName,
                onSubmit: { Task { await saveNameAndLike(post) } },
                onCancel: { pendingLikePost = nil }
            )
            .tint(accent)
            .presentationDetents([.medium, .large])
        }
        .sheet(isPresented: $showTeamPicker) {
            if let sport = selectedSport {
                TeamThemePickerSheet(sport: sport)
                    .presentationDetents([.medium, .large])
            }
        }
        .fullScreenCover(item: $lightboxURL) { url in
            MediaLightboxView(url: url)
        }
        .confirmationDialog(
            "Beitrag melden",
            isPresented: Binding(get: { reportingPost != nil }, set: { if !$0 { reportingPost = nil } }),
            titleVisibility: .visible
        ) {
            if let post = reportingPost {
                ForEach(ReportReason.allCases) { reason in
                    Button(reason.title, role: .destructive) {
                        Task { await report(post, reason: reason) }
                    }
                }
            }
            Button("Abbrechen", role: .cancel) { reportingPost = nil }
        } message: {
            Text("Gemeldete Beiträge werden sofort ausgeblendet.")
        }
        .alert(
            blockingTarget.map { "\($0.name) blockieren?" } ?? "Nutzer blockieren?",
            isPresented: Binding(get: { blockingTarget != nil }, set: { if !$0 { blockingTarget = nil } })
        ) {
            Button("Abbrechen", role: .cancel) { blockingTarget = nil }
            if let target = blockingTarget {
                Button("Blockieren", role: .destructive) {
                    Task { await block(target) }
                }
            }
        } message: {
            Text("Alle Beiträge und Kommentare dieser Person werden sofort ausgeblendet.")
        }
        .alert(
            "Beitrag löschen?",
            isPresented: Binding(get: { deletingPost != nil }, set: { if !$0 { deletingPost = nil } })
        ) {
            Button("Abbrechen", role: .cancel) { deletingPost = nil }
            if let post = deletingPost {
                Button("Löschen", role: .destructive) {
                    Task { await deleteOwnPost(post) }
                }
            }
        } message: {
            Text("Dieser Beitrag wird dauerhaft aus dem Feed entfernt.")
        }
    }

    // MARK: - Top Navigation Bar (Left: Sporty Logo, Right: Create Post + Messages + Safety)

    private var feedTopBar: some View {
        HStack(spacing: 12) {
            Button(action: openSportSwitcher) {
                SportyWordmarkView(accent: accent, subtitle: selectedSport?.shortTitle)
            }
            .buttonStyle(.plain)

            Spacer()

            Button {
                SportyHaptics.impact(.light)
                showComposer = true
            } label: {
                Image(systemName: "plus")
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(.primary)
                    .frame(width: 40, height: 40)
                    .sportyGlassCircle()
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Beitrag erstellen")

            Button {
                SportyHaptics.selection()
                openMessages()
            } label: {
                ZStack(alignment: .topTrailing) {
                    Image(systemName: "paperplane")
                        .font(.system(size: 15, weight: .semibold))
                        .foregroundStyle(.primary)
                        .frame(width: 40, height: 40)
                        .sportyGlassCircle()
                    if appState.unreadMessagesCount > 0 {
                        Circle()
                            .fill(SportyTheme.danger)
                            .frame(width: 10, height: 10)
                            .offset(x: -2, y: 2)
                    }
                }
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Nachrichten")

            Button {
                SportyHaptics.selection()
                openSafetyInfo()
            } label: {
                Image(systemName: "shield.lefthalf.filled")
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(.primary)
                    .frame(width: 40, height: 40)
                    .sportyGlassCircle()
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Sicherheit & Info")
        }
        .padding(.horizontal, SportySpacing.lg)
        .padding(.vertical, 6)
        .background(
            SportyTheme.background.opacity(0.92)
                .ignoresSafeArea(edges: .top)
        )
    }

    // MARK: - Sport World Context Header

    @ViewBuilder
    private var sportContextHeader: some View {
        if let sport = selectedSport {
            let world = sport.worldProfile
            let teams = TeamTheme.teams(for: sport)
            VStack(alignment: .leading, spacing: 10) {
                HStack(spacing: 10) {
                    Image(systemName: world.motifSymbol)
                        .font(.title3.weight(.semibold))
                        .foregroundStyle(accent)
                        .frame(width: 40, height: 40)
                        .background(accent.opacity(0.15), in: RoundedRectangle(cornerRadius: 12, style: .continuous))

                    VStack(alignment: .leading, spacing: 2) {
                        HStack(spacing: 6) {
                            Text(sport.title)
                                .font(.headline)
                            if let team = appState.activeTeamTheme {
                                Text("· \(team.shortName)")
                                    .font(.subheadline.weight(.semibold))
                                    .foregroundStyle(accent)
                            }
                        }
                        Text(world.tagline)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }

                    Spacer()

                    if !teams.isEmpty {
                        Button {
                            showTeamPicker = true
                        } label: {
                            Label(appState.activeTeamTheme?.shortName ?? "Team", systemImage: "paintpalette")
                                .font(.caption.weight(.semibold))
                                .padding(.horizontal, 10)
                                .padding(.vertical, 6)
                                .foregroundStyle(accent)
                                .background(accent.opacity(0.14), in: .capsule)
                        }
                        .buttonStyle(.plain)
                    }
                }

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(world.highlightChips, id: \.self) { chip in
                            Text(chip)
                                .font(.caption.weight(.medium))
                                .foregroundStyle(.secondary)
                                .padding(.horizontal, 10)
                                .padding(.vertical, 5)
                                .background(SportyTheme.surface, in: .capsule)
                        }
                    }
                }
            }
            .padding(14)
            .background(
                LinearGradient(
                    colors: [accent.opacity(0.10), SportyTheme.surface],
                    startPoint: .topLeading,
                    endPoint: .bottomTrailing
                ),
                in: RoundedRectangle(cornerRadius: SportyRadius.lg, style: .continuous)
            )
            .overlay(
                RoundedRectangle(cornerRadius: SportyRadius.lg, style: .continuous)
                    .strokeBorder(accent.opacity(0.22), lineWidth: 1)
            )
            .padding(.horizontal, SportySpacing.lg)
        } else {
            // Edge-to-edge horizontal sport switcher strip (fixes UX-03 clipping!)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    Button {
                        SportyHaptics.selection()
                        selectedSport = nil
                    } label: {
                        Text("Alle")
                            .font(.subheadline.weight(.semibold))
                            .padding(.horizontal, 14)
                            .padding(.vertical, 8)
                    }
                    .buttonStyle(.plain)
                    .sportyGlassPill(selected: selectedSport == nil, tint: accent)

                    ForEach(Sport.allCases) { item in
                        let itemTint = item.resolvedTint(selectedTeamId: appState.selectedTeams[item.rawValue])
                        Button {
                            SportyHaptics.selection()
                            withAnimation(.snappy(duration: 0.25)) {
                                selectedSport = item
                            }
                        } label: {
                            Label(item.shortTitle, systemImage: item.symbolName)
                                .font(.subheadline.weight(.semibold))
                                .padding(.horizontal, 13)
                                .padding(.vertical, 8)
                        }
                        .buttonStyle(.plain)
                        .sportyGlassPill(selected: selectedSport == item, tint: itemTint)
                    }
                }
                .padding(.horizontal, SportySpacing.lg)
                .padding(.vertical, 4)
            }
        }
    }

    private var demoBanner: some View {
        HStack(spacing: 8) {
            Image(systemName: "sparkles")
                .foregroundStyle(accent)
            Text("Demo-Modus aktiv · Interaktionen verändern keine Live-Daten")
                .font(.caption.weight(.medium))
                .foregroundStyle(.secondary)
            Spacer()
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .background(accent.opacity(0.10), in: RoundedRectangle(cornerRadius: SportyRadius.md, style: .continuous))
    }

    private func noticeBanner(_ text: String) -> some View {
        HStack(spacing: 10) {
            Image(systemName: "checkmark.shield.fill")
                .foregroundStyle(SportyTheme.confirmed)
            Text(text)
                .font(.footnote)
                .foregroundStyle(.primary)
            Spacer()
            Button {
                safetyNotice = nil
            } label: {
                Image(systemName: "xmark")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.secondary)
                    .frame(width: 28, height: 28)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Hinweis schließen")
        }
        .padding(12)
        .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: SportyRadius.md, style: .continuous))
    }

    private var emptyFeedView: some View {
        VStack(spacing: 14) {
            Image(systemName: selectedSport?.symbolName ?? "rectangle.stack")
                .font(.system(size: 36))
                .foregroundStyle(accent)
            Text("Noch keine Beiträge")
                .font(.headline)
            Text("Teile ein Foto, eine Frage oder eine Spielrunde mit der Community.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
            SportyPrimaryButton(title: "Ersten Beitrag erstellen", systemImage: "plus", tint: accent) {
                showComposer = true
            }
            .frame(maxWidth: 260)
        }
    }

    // MARK: - Actions (Optimistic Likes with Rollback, Report, Block, Delete)

    private func handleLikeTap(_ post: Post) {
        guard likeBusyId == nil else { return }
        if appState.isDemoMode {
            applyLocalDemoLike(postId: post.id, forceLike: false)
            return
        }
        if viewer == nil {
            namePromptInput = appState.displayName
            namePromptError = nil
            pendingLikePost = post
            return
        }
        Task { await toggleLike(post) }
    }

    private func handleDoubleTapLike(_ post: Post) {
        SportyHaptics.impact(.medium)
        if post.liked { return }
        if appState.isDemoMode {
            applyLocalDemoLike(postId: post.id, forceLike: true)
            return
        }
        if viewer == nil {
            namePromptInput = appState.displayName
            namePromptError = nil
            pendingLikePost = post
            return
        }
        Task { await toggleLike(post) }
    }

    private func applyLocalDemoLike(postId: String, forceLike: Bool) {
        guard let idx = posts?.firstIndex(where: { $0.id == postId }) else { return }
        let wasLiked = posts?[idx].liked ?? false
        let nowLiked = forceLike ? true : !wasLiked
        if nowLiked != wasLiked {
            posts?[idx].liked = nowLiked
            posts?[idx].likes = max(0, (posts?[idx].likes ?? 0) + (nowLiked ? 1 : -1))
            SportyHaptics.impact(.light)
        }
    }

    private func saveNameAndLike(_ post: Post) async {
        guard !savingName else { return }
        savingName = true
        namePromptError = nil
        defer { savingName = false }
        do {
            let saved = try await api.saveCommunityProfile(name: namePromptInput)
            viewer = saved
            appState.displayName = saved.name
            pendingLikePost = nil
            await toggleLike(post)
        } catch {
            namePromptError = error.localizedDescription
        }
    }

    private func toggleLike(_ post: Post) async {
        guard let idx = posts?.firstIndex(where: { $0.id == post.id }) else { return }
        likeBusyId = post.id
        defer { likeBusyId = nil }

        let oldLiked = post.liked
        let oldCount = post.likes
        let targetLiked = !oldLiked
        // Optimistic UI update
        posts?[idx].liked = targetLiked
        posts?[idx].likes = max(0, oldCount + (targetLiked ? 1 : -1))
        SportyHaptics.impact(.light)

        do {
            let response = try await api.setLike(postId: post.id, liked: targetLiked)
            if let currentIdx = posts?.firstIndex(where: { $0.id == post.id }) {
                posts?[currentIdx].liked = response.liked
                posts?[currentIdx].likes = response.likes
            }
        } catch {
            // Rollback on failure
            if let currentIdx = posts?.firstIndex(where: { $0.id == post.id }) {
                posts?[currentIdx].liked = oldLiked
                posts?[currentIdx].likes = oldCount
            }
            self.error = error.localizedDescription
        }
    }

    private func updateCommentCount(postId: String, count: Int) {
        if let idx = posts?.firstIndex(where: { $0.id == postId }) {
            posts?[idx].commentCount = count
        }
    }

    private func report(_ post: Post, reason: ReportReason) async {
        reportingPost = nil
        if appState.isDemoMode {
            safety.hidePost(post.id)
            safetyNotice = "Demo-Modus: Beitrag lokal ausgeblendet."
            SportyHaptics.notify(.success)
            return
        }
        do {
            try await api.reportPost(postId: post.id, reason: reason)
            safety.hidePost(post.id)
            safetyNotice = "Beitrag gemeldet und ausgeblendet."
            SportyHaptics.notify(.success)
        } catch {
            safety.hidePost(post.id)
            self.error = "Meldung konnte nicht übermittelt werden (\(error.localizedDescription)). Der Beitrag wurde lokal ausgeblendet – bitte erneut versuchen."
            SportyHaptics.notify(.error)
        }
    }

    private func block(_ target: BlockedProfile) async {
        blockingTarget = nil
        safety.blockUser(id: target.id, name: target.name)
        if appState.isDemoMode || viewer == nil {
            safetyNotice = "\(target.name) wurde blockiert. Inhalte wurden ausgeblendet."
            SportyHaptics.notify(.warning)
            return
        }
        do {
            try await api.setBlock(profileId: target.id, blocked: true)
            safetyNotice = "\(target.name) wurde blockiert. Inhalte wurden ausgeblendet."
            SportyHaptics.notify(.warning)
        } catch {
            self.error = "Blockierung lokal aktiv, Server-Synchronisierung fehlgeschlagen: \(error.localizedDescription)"
            SportyHaptics.notify(.error)
        }
    }

    private func deleteOwnPost(_ post: Post) async {
        deletingPost = nil
        if appState.isDemoMode {
            posts?.removeAll { $0.id == post.id }
            return
        }
        do {
            try await api.deletePost(postId: post.id)
            posts?.removeAll { $0.id == post.id }
            SportyHaptics.notify(.success)
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func load() async {
        let selection = selectedSport
        if appState.isDemoMode {
            posts = DemoDataProvider.posts(for: selection)
            viewer = CommunityViewer(id: "demo-viewer", name: appState.displayName.isEmpty ? "Gast" : appState.displayName)
            error = nil
            return
        }
        do {
            let result = try await api.feed(selection)
            guard !Task.isCancelled, selectedSport == selection else { return }
            posts = result.posts
            viewer = result.viewer
            if let v = result.viewer {
                if appState.displayName.isEmpty { appState.displayName = v.name }
                appState.publishedPostsCount = result.posts.filter(\.own).count
                if let serverBlocks = try? await api.blockedProfiles() {
                    safety.mergeServerBlocks(serverBlocks)
                }
            }
            error = nil
        } catch {
            if !Task.isCancelled && selectedSport == selection {
                self.error = error.localizedDescription
            }
        }
    }
}

// MARK: - Feed Post Card (Instagram-grade hierarchy, zero clipping, Double-Tap Like + Bookmark)

private struct FeedPostCard: View {
    let post: Post
    let baseURL: URL
    let accent: Color
    let isSaved: Bool
    let likeBusy: Bool
    let onLike: () -> Void
    let onDoubleTapLike: () -> Void
    let onComments: () -> Void
    let onToggleSave: () -> Void
    let onOpenAuthor: () -> Void
    let onOpenMedia: (URL) -> Void
    let onReport: () -> Void
    let onBlock: () -> Void
    let onDelete: () -> Void
    let onOpenRound: (String) -> Void

    @State private var showHeartBurst = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var knownSport: Sport? { Sport(rawValue: post.sport) }
    private var sportTint: Color { knownSport?.tintColor ?? accent }

    private var mediaFullURL: URL? {
        guard let media = post.mediaUrl, media.hasPrefix("/api/community/posts/") else { return nil }
        return URL(string: media, relativeTo: baseURL)
    }

    private var kindBadge: (label: String, icon: String)? {
        switch post.kind {
        case "invitation": ("Einladung", "calendar.badge.plus")
        case "question": ("Frage", "questionmark.bubble")
        default: nil
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            // Author Header
            HStack(spacing: 10) {
                Button(action: onOpenAuthor) {
                    HStack(spacing: 10) {
                        SportyAvatarView(name: post.author, tint: sportTint, size: 38)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(post.author)
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(.primary)
                                .lineLimit(1)
                            HStack(spacing: 4) {
                                if let knownSport {
                                    Image(systemName: knownSport.symbolName)
                                        .font(.caption2)
                                        .foregroundStyle(sportTint)
                                }
                                Text("\(Sport.displayName(for: post.sport)) · \(post.createdAt.formatted(.relative(presentation: .named)))")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                    .lineLimit(1)
                            }
                        }
                    }
                }
                .buttonStyle(.plain)

                Spacer(minLength: 8)

                if let badge = kindBadge {
                    Label(badge.label, systemImage: badge.icon)
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(sportTint)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(sportTint.opacity(0.13), in: .capsule)
                }

                Menu {
                    if post.own {
                        Button(role: .destructive, action: onDelete) {
                            Label("Beitrag löschen", systemImage: "trash")
                        }
                    } else {
                        Button(role: .destructive, action: onReport) {
                            Label("Beitrag melden", systemImage: "flag")
                        }
                        if !post.authorId.isEmpty {
                            Button(role: .destructive, action: onBlock) {
                                Label("\(post.author) blockieren", systemImage: "hand.raised")
                            }
                        }
                    }
                } label: {
                    Image(systemName: "ellipsis")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(.secondary)
                        .frame(width: 44, height: 44)
                        .contentShape(Rectangle())
                }
                .accessibilityLabel("Beitragsoptionen")
            }
            .padding(.horizontal, SportySpacing.lg)

            // Edge-to-edge bounded 4:5 media with Double-Tap Like + Lightbox tap (fixes UX-06 & UX-07!)
            if let url = mediaFullURL {
                ZStack {
                    SportyCachedImage(url: url, aspectRatio: 4.0 / 5.0)
                        .frame(maxWidth: .infinity)
                        .contentShape(Rectangle())
                        .onTapGesture(count: 2) {
                            triggerHeartBurst()
                            onDoubleTapLike()
                        }
                        .onTapGesture(count: 1) {
                            onOpenMedia(url)
                        }

                    if showHeartBurst {
                        Image(systemName: "heart.fill")
                            .font(.system(size: 76, weight: .bold))
                            .foregroundStyle(.white)
                            .shadow(color: .black.opacity(0.35), radius: 14, y: 4)
                            .transition(.scale(scale: 0.4).combined(with: .opacity))
                    }
                }
            }

            // Shared Round Invitation Card
            if let invitation = post.round {
                Button {
                    SportyHaptics.selection()
                    onOpenRound(invitation.id)
                } label: {
                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 5) {
                            Text(invitation.title)
                                .font(.headline)
                                .foregroundStyle(.primary)
                                .multilineTextAlignment(.leading)
                            Text("\(invitation.startsAt.formatted(date: .abbreviated, time: .shortened)) · \(invitation.venue)")
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                                .lineLimit(2)
                            roundStatusChip(invitation)
                        }
                        Spacer()
                        Image(systemName: "chevron.right")
                            .font(.footnote.weight(.semibold))
                            .foregroundStyle(.secondary)
                    }
                    .padding(14)
                    .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: SportyRadius.lg, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: SportyRadius.lg, style: .continuous)
                            .strokeBorder(sportTint.opacity(0.22), lineWidth: 1)
                    )
                }
                .buttonStyle(.plain)
                .padding(.horizontal, SportySpacing.lg)
            } else if !post.text.isEmpty && mediaFullURL == nil {
                structuredTextBody(post.text)
                    .padding(.horizontal, SportySpacing.lg)
            }

            // Action Row (Heart, Comment, Share, Trailing Bookmark)
            HStack(spacing: 18) {
                Button(action: onLike) {
                    HStack(spacing: 5) {
                        Image(systemName: post.liked ? "heart.fill" : "heart")
                            .foregroundStyle(post.liked ? Color.red : Color.primary)
                            .symbolEffect(.bounce, value: post.liked)
                        if post.likes > 0 {
                            Text("\(post.likes)")
                                .font(.subheadline.weight(.medium).monospacedDigit())
                                .foregroundStyle(.primary)
                        }
                    }
                    .frame(minWidth: 36, minHeight: 36, alignment: .leading)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .disabled(likeBusy)
                .accessibilityLabel(post.liked ? "Gefällt mir entfernen" : "Gefällt mir")

                Button(action: onComments) {
                    HStack(spacing: 5) {
                        Image(systemName: "bubble.right")
                            .foregroundStyle(.primary)
                        if post.commentCount > 0 {
                            Text("\(post.commentCount)")
                                .font(.subheadline.weight(.medium).monospacedDigit())
                                .foregroundStyle(.primary)
                        }
                    }
                    .frame(minWidth: 36, minHeight: 36, alignment: .leading)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Kommentare öffnen")

                ShareLink(item: RoundLink.post(post.id)) {
                    Image(systemName: "paperplane")
                        .foregroundStyle(.primary)
                        .frame(width: 36, height: 36)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Beitrag teilen")

                Spacer()

                Button(action: onToggleSave) {
                    Image(systemName: isSaved ? "bookmark.fill" : "bookmark")
                        .foregroundStyle(isSaved ? sportTint : Color.primary)
                        .symbolEffect(.bounce, value: isSaved)
                        .frame(width: 36, height: 36)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(isSaved ? "Gespeicherten Beitrag entfernen" : "Beitrag speichern")
            }
            .font(.system(size: 20))
            .padding(.horizontal, SportySpacing.lg)

            // Photo Caption (explicitly width-constrained — zero right/bottom clipping!)
            if mediaFullURL != nil && !post.text.isEmpty {
                (Text(post.author).fontWeight(.semibold) + Text("  ") + Text(post.text))
                    .font(.subheadline)
                    .foregroundStyle(.primary)
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, SportySpacing.lg)
            }
        }
        .padding(.vertical, 14)
    }

    @ViewBuilder
    private func structuredTextBody(_ raw: String) -> some View {
        let lines = raw.components(separatedBy: .newlines).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
        let metaLines = lines.filter { $0.contains(" · ") }
        let mainLines = lines.filter { !$0.contains(" · ") }

        VStack(alignment: .leading, spacing: 8) {
            if !mainLines.isEmpty {
                Text(mainLines.joined(separator: "\n"))
                    .font(.body)
                    .foregroundStyle(.primary)
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            if !metaLines.isEmpty {
                VStack(alignment: .leading, spacing: 4) {
                    ForEach(metaLines, id: \.self) { line in
                        Text(line)
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                }
                .padding(10)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: SportyRadius.md, style: .continuous))
            }
        }
    }

    @ViewBuilder
    private func roundStatusChip(_ inv: Post.Invitation) -> some View {
        if inv.state == "cancelled" {
            Label("Abgesagt", systemImage: "xmark.circle.fill")
                .font(.caption.weight(.semibold))
                .foregroundStyle(SportyTheme.danger)
        } else if inv.myStatus == "accepted" {
            Label("Du bist dabei", systemImage: "checkmark.circle.fill")
                .font(.caption.weight(.semibold))
                .foregroundStyle(SportyTheme.confirmed)
        } else if inv.myStatus == "pending" {
            Label("Anfrage offen", systemImage: "clock.fill")
                .font(.caption.weight(.semibold))
                .foregroundStyle(SportyTheme.pending)
        } else if inv.upcoming == false {
            Label("Vergangener Termin", systemImage: "clock.arrow.circlepath")
                .font(.caption.weight(.medium))
                .foregroundStyle(.secondary)
        } else if let open = inv.openSpots {
            Label(open > 0 ? "\(open) Plätze frei" : "Ausgebucht", systemImage: open > 0 ? "person.badge.plus" : "person.2.fill")
                .font(.caption.weight(.semibold))
                .foregroundStyle(open > 0 ? SportyTheme.confirmed : .secondary)
        }
    }

    private func triggerHeartBurst() {
        guard !reduceMotion else { return }
        withAnimation(.spring(response: 0.28, dampingFraction: 0.65)) {
            showHeartBurst = true
        }
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(650))
            withAnimation(.easeOut(duration: 0.25)) {
                showHeartBurst = false
            }
        }
    }
}

// MARK: - Fullscreen Media Lightbox (Pinch-to-Zoom + Double-Tap Zoom)

extension URL: @retroactive Identifiable {
    public var id: String { absoluteString }
}

struct MediaLightboxView: View {
    let url: URL
    @Environment(\.dismiss) private var dismiss
    @State private var scale: CGFloat = 1.0
    @State private var lastScale: CGFloat = 1.0

    var body: some View {
        ZStack(alignment: .topTrailing) {
            Color.black.ignoresSafeArea()

            SportyCachedImage(url: url, aspectRatio: 1.0, contentMode: .fit)
                .scaleEffect(scale)
                .gesture(
                    MagnificationGesture()
                        .onChanged { value in
                            scale = min(4.0, max(1.0, lastScale * value))
                        }
                        .onEnded { _ in
                            lastScale = scale
                        }
                )
                .onTapGesture(count: 2) {
                    withAnimation(.spring(response: 0.3, dampingFraction: 0.8)) {
                        scale = scale > 1.2 ? 1.0 : 2.2
                        lastScale = scale
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)

            Button {
                dismiss()
            } label: {
                Image(systemName: "xmark")
                    .font(.headline)
                    .foregroundStyle(.white)
                    .frame(width: 44, height: 44)
                    .background(.ultraThinMaterial, in: Circle())
            }
            .padding(16)
            .accessibilityLabel("Bild schließen")
        }
    }
}

// MARK: - Create Post Composer Sheet (Text, Question, Photo JPEG)

struct CreatePostSheet: View {
    let api: SportyAPI
    let defaultSport: Sport
    let initialViewer: CommunityViewer?
    let accent: Color
    let onCreated: (Post, CommunityViewer?) -> Void
    let onOpenSafetyInfo: () -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var appState = SportyAppState.shared
    @State private var safety = SportySafetyStore.shared

    @State private var sport: Sport = .tennis
    @State private var kind: String = "text"
    @State private var text = ""
    @State private var displayName = ""
    @State private var pickedItem: PhotosPickerItem?
    @State private var pickedImage: UIImage?
    @State private var busy = false
    @State private var error: String?
    @State private var showSafetySheet = false

    private var canPublish: Bool {
        guard safety.hasAcceptedGuidelines else { return false }
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        let hasName = initialViewer != nil || appState.isDemoMode || displayName.trimmingCharacters(in: .whitespacesAndNewlines).count >= 2
        if kind == "photo" {
            return hasName && pickedImage != nil && trimmed.count <= 500
        }
        return hasName && trimmed.count >= 1 && trimmed.count <= 500
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Sportwelt & Art") {
                    Picker("Sportart", selection: $sport) {
                        ForEach(Sport.allCases) { item in
                            Label(item.title, systemImage: item.symbolName).tag(item)
                        }
                    }
                    Picker("Beitragsart", selection: $kind) {
                        Text("Beitrag").tag("text")
                        Text("Frage").tag("question")
                        Text("Foto").tag("photo")
                    }
                    .pickerStyle(.segmented)
                }

                if kind == "photo" {
                    let hasPickedImage = pickedImage != nil
                    Section("Foto (JPEG)") {
                        PhotosPicker(selection: $pickedItem, matching: .images) {
                            Label(hasPickedImage ? "Anderes Foto wählen" : "Foto aus Mediathek wählen", systemImage: "photo.on.rectangle.angled")
                                .foregroundStyle(accent)
                        }
                        if let pickedImage {
                            Image(uiImage: pickedImage)
                                .resizable()
                                .scaledToFill()
                                .frame(maxWidth: .infinity)
                                .frame(height: 220)
                                .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                        }
                    }
                }

                Section {
                    TextField(
                        kind == "question" ? "Stelle deine Frage an die Community …" : "Was läuft gerade auf dem Platz oder der Matte?",
                        text: $text,
                        axis: .vertical
                    )
                    .lineLimit(3...8)
                } header: {
                    Text(kind == "photo" ? "Bildunterschrift (optional)" : "Dein Beitrag")
                } footer: {
                    Text("\(text.count) / 500 Zeichen")
                }

                if initialViewer == nil && !appState.isDemoMode {
                    Section("Öffentlicher Anzeigename") {
                        TextField("Dein Name", text: $displayName)
                    }
                }

                if !safety.hasAcceptedGuidelines {
                    Section {
                        Toggle(isOn: $safety.hasAcceptedGuidelines) {
                            Text("Community-Regeln akzeptieren (kein Spam, keine Belästigung).")
                                .font(.footnote)
                        }
                        .tint(accent)
                        Button("Regeln & Datenschutz ansehen") {
                            showSafetySheet = true
                        }
                        .font(.footnote)
                        .foregroundStyle(accent)
                    }
                }

                if let error {
                    Section {
                        Text(error).foregroundStyle(SportyTheme.danger)
                    }
                }

                Section {
                    SportyPrimaryButton(
                        title: busy ? "Wird veröffentlicht …" : "Veröffentlichen",
                        systemImage: "paperplane.fill",
                        tint: accent,
                        busy: busy,
                        disabled: !canPublish
                    ) {
                        Task { await publish() }
                    }
                    .listRowInsets(EdgeInsets(top: 6, leading: 0, bottom: 6, trailing: 0))
                    .listRowBackground(Color.clear)
                }
            }
            .navigationTitle("Neuer Beitrag")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button { dismiss() } label: { Image(systemName: "xmark") }
                        .disabled(busy)
                        .accessibilityLabel("Abbrechen")
                }
            }
            .onAppear {
                sport = defaultSport
                if displayName.isEmpty { displayName = appState.displayName }
            }
            .onChange(of: pickedItem) { _, newItem in
                Task {
                    if let data = try? await newItem?.loadTransferable(type: Data.self),
                       let img = UIImage(data: data) {
                        pickedImage = img
                    }
                }
            }
            .sheet(isPresented: $showSafetySheet) {
                SafetyAndInfoView(api: api) {}
            }
        }
    }

    private func publish() async {
        guard canPublish, !busy else { return }
        busy = true
        error = nil
        defer { busy = false }

        if appState.isDemoMode {
            let demoPost = Post(
                demoId: UUID().uuidString.lowercased(),
                author: appState.displayName.isEmpty ? "Du (Demo)" : appState.displayName,
                authorId: "demo-viewer",
                sport: sport.rawValue,
                kind: kind,
                text: text.trimmingCharacters(in: .whitespacesAndNewlines),
                createdAt: Date(),
                own: true
            )
            onCreated(demoPost, nil)
            dismiss()
            return
        }

        do {
            var savedViewer = initialViewer
            if savedViewer == nil {
                let saved = try await api.saveCommunityProfile(name: displayName)
                savedViewer = saved
                appState.displayName = saved.name
            }
            var dataURL: String? = nil
            if kind == "photo", let pickedImage {
                guard let encoded = Self.encodeServerJpegDataURL(pickedImage) else {
                    error = "Foto konnte nicht auf die zulässige JPEG-Größe komprimiert werden."
                    return
                }
                dataURL = encoded
            }
            let post = try await api.createPost(
                sport: sport.rawValue,
                kind: kind,
                text: text.trimmingCharacters(in: .whitespacesAndNewlines),
                jpegDataURL: dataURL
            )
            onCreated(post, savedViewer)
            dismiss()
        } catch {
            self.error = error.localizedDescription
        }
    }

    /// Resizes to <= 1200px and encodes JPEG within the server's 460,800 base64 char limit.
    private static func encodeServerJpegDataURL(_ image: UIImage) -> String? {
        let maxSide: CGFloat = 1200
        let size = image.size
        let scale = min(1.0, maxSide / max(size.width, size.height))
        let targetSize = CGSize(width: max(1, floor(size.width * scale)), height: max(1, floor(size.height * scale)))
        let renderer = UIGraphicsImageRenderer(size: targetSize)
        let resized = renderer.image { _ in
            image.draw(in: CGRect(origin: .zero, size: targetSize))
        }
        for quality in [0.78, 0.62, 0.46, 0.32, 0.22] {
            if let jpeg = resized.jpegData(compressionQuality: quality) {
                let b64 = jpeg.base64EncodedString()
                if b64.count <= 450_000 {
                    return "data:image/jpeg;base64,\(b64)"
                }
            }
        }
        return nil
    }
}

// MARK: - Instagram-Style Comments Sheet

private struct CommentsSheetView: View {
    let api: SportyAPI
    let post: Post
    let initialViewer: CommunityViewer?
    let accent: Color
    let onViewerSaved: (CommunityViewer) -> Void
    let onCountChange: (Int) -> Void
    let onOpenAuthor: (String, String) -> Void
    let onOpenSafetyInfo: () -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var appState = SportyAppState.shared
    @State private var safety = SportySafetyStore.shared
    @State private var viewer: CommunityViewer?
    @State private var comments: [PostComment] = []
    @State private var loading = true
    @State private var error: String?
    @State private var moderationNotice: String?
    @State private var blockingCommentAuthor: BlockedProfile?
    @State private var draftText = ""
    @State private var displayName = ""
    @State private var submitting = false
    @State private var deletingId: String?

    private var visibleComments: [PostComment] {
        comments.filter { safety.isCommentVisible($0) }
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                List {
                    if let moderationNotice {
                        Section {
                            Label(moderationNotice, systemImage: "checkmark.shield.fill")
                                .font(.footnote)
                                .foregroundStyle(SportyTheme.confirmed)
                        }
                    }

                    if let error {
                        Section {
                            Text(error).foregroundStyle(SportyTheme.danger)
                        }
                    }

                    if loading {
                        HStack {
                            Spacer()
                            ProgressView("Kommentare werden geladen …")
                            Spacer()
                        }
                        .listRowSeparator(.hidden)
                    } else if visibleComments.isEmpty {
                        ContentUnavailableView(
                            "Noch keine Kommentare",
                            systemImage: "bubble.left.and.bubble.right",
                            description: Text("Starte die Unterhaltung mit dem ersten öffentlichen Kommentar.")
                        )
                        .listRowSeparator(.hidden)
                    } else {
                        ForEach(visibleComments) { comment in
                            HStack(alignment: .top, spacing: 10) {
                                Button {
                                    if !comment.authorId.isEmpty {
                                        onOpenAuthor(comment.authorId, comment.author)
                                    }
                                } label: {
                                    SportyAvatarView(name: comment.author, tint: accent, size: 32)
                                }
                                .buttonStyle(.plain)

                                VStack(alignment: .leading, spacing: 3) {
                                    HStack(spacing: 6) {
                                        Button {
                                            if !comment.authorId.isEmpty {
                                                onOpenAuthor(comment.authorId, comment.author)
                                            }
                                        } label: {
                                            Text(comment.author)
                                                .font(.subheadline.weight(.semibold))
                                                .foregroundStyle(.primary)
                                        }
                                        .buttonStyle(.plain)

                                        Text(comment.createdAt.formatted(.relative(presentation: .named)))
                                            .font(.caption)
                                            .foregroundStyle(.secondary)
                                        Spacer()
                                        if !comment.own {
                                            Menu {
                                                Button {
                                                    safety.hideComment(comment.id)
                                                    moderationNotice = "Kommentar ausgeblendet."
                                                    SportyHaptics.selection()
                                                } label: {
                                                    Label("Kommentar ausblenden", systemImage: "eye.slash")
                                                }
                                                if !comment.authorId.isEmpty {
                                                    Button(role: .destructive) {
                                                        blockingCommentAuthor = BlockedProfile(id: comment.authorId, name: comment.author)
                                                    } label: {
                                                        Label("\(comment.author) blockieren", systemImage: "hand.raised")
                                                    }
                                                }
                                            } label: {
                                                Image(systemName: "ellipsis")
                                                    .font(.caption.weight(.semibold))
                                                    .foregroundStyle(.secondary)
                                                    .frame(width: 32, height: 28)
                                                    .contentShape(Rectangle())
                                            }
                                            .accessibilityLabel("Kommentaroptionen")
                                        }
                                    }
                                    Text(comment.text)
                                        .font(.subheadline)
                                        .foregroundStyle(.primary)
                                        .fixedSize(horizontal: false, vertical: true)
                                }
                            }
                            .padding(.vertical, 4)
                            .swipeActions(edge: .trailing, allowsFullSwipe: true) {
                                if comment.own {
                                    Button(role: .destructive) {
                                        Task { await delete(comment) }
                                    } label: {
                                        Label("Löschen", systemImage: "trash")
                                    }
                                }
                            }
                        }
                    }
                }
                .listStyle(.plain)

                Divider()

                // Compact Instagram-style composer bar
                VStack(spacing: 8) {
                    if !safety.hasAcceptedGuidelines {
                        Button {
                            SportyHaptics.selection()
                            safety.hasAcceptedGuidelines = true
                        } label: {
                            HStack(spacing: 8) {
                                Image(systemName: "checkmark.shield")
                                    .foregroundStyle(accent)
                                Text("Community-Regeln einmalig akzeptieren (kein Spam, respektvoll)")
                                    .font(.caption)
                                    .foregroundStyle(.primary)
                                    .multilineTextAlignment(.leading)
                                Spacer()
                                Text("OK")
                                    .font(.caption.weight(.bold))
                                    .foregroundStyle(.white)
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 4)
                                    .background(accent, in: .capsule)
                            }
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                            .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        }
                        .buttonStyle(.plain)
                    }

                    if viewer == nil && !appState.isDemoMode {
                        TextField("Dein Anzeigename", text: $displayName)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 9)
                            .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                            .disabled(submitting)
                    }

                    HStack(spacing: 10) {
                        TextField("Öffentlich kommentieren …", text: $draftText, axis: .vertical)
                            .lineLimit(1...4)
                            .padding(.horizontal, 14)
                            .padding(.vertical, 10)
                            .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                            .disabled(submitting)

                        Button {
                            Task { await submit() }
                        } label: {
                            Image(systemName: "arrow.up.circle.fill")
                                .font(.system(size: 32))
                                .foregroundStyle(canSubmit ? accent : Color.secondary.opacity(0.45))
                        }
                        .disabled(!canSubmit || submitting)
                        .accessibilityLabel("Kommentar senden")
                    }
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 10)
                .background(SportyTheme.background)
            }
            .navigationTitle("Kommentare")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button { dismiss() } label: { Image(systemName: "xmark") }
                        .accessibilityLabel("Schließen")
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button(action: onOpenSafetyInfo) {
                        Image(systemName: "shield.lefthalf.filled")
                    }
                    .accessibilityLabel("Community-Regeln und Sicherheit")
                }
            }
            .alert(
                blockingCommentAuthor.map { "\($0.name) blockieren?" } ?? "Nutzer blockieren?",
                isPresented: Binding(get: { blockingCommentAuthor != nil }, set: { if !$0 { blockingCommentAuthor = nil } })
            ) {
                Button("Abbrechen", role: .cancel) { blockingCommentAuthor = nil }
                if let target = blockingCommentAuthor {
                    Button("Blockieren", role: .destructive) {
                        Task { await blockAuthor(target) }
                    }
                }
            } message: {
                Text("Alle Beiträge und Kommentare dieser Person werden sofort ausgeblendet.")
            }
            .task {
                viewer = initialViewer
                if displayName.isEmpty { displayName = appState.displayName }
                await loadComments()
            }
        }
    }

    private var canSubmit: Bool {
        guard safety.hasAcceptedGuidelines else { return false }
        let hasText = !draftText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        if viewer != nil || appState.isDemoMode { return hasText }
        return hasText && displayName.trimmingCharacters(in: .whitespacesAndNewlines).count >= 2
    }

    private func blockAuthor(_ target: BlockedProfile) async {
        blockingCommentAuthor = nil
        safety.blockUser(id: target.id, name: target.name)
        if appState.isDemoMode || viewer == nil {
            moderationNotice = "\(target.name) wurde blockiert."
            SportyHaptics.notify(.warning)
            return
        }
        do {
            try await api.setBlock(profileId: target.id, blocked: true)
            moderationNotice = "\(target.name) wurde blockiert."
            SportyHaptics.notify(.warning)
        } catch {
            self.error = "Blockierung lokal aktiv, Server-Abgleich fehlgeschlagen: \(error.localizedDescription)"
            SportyHaptics.notify(.error)
        }
    }

    private func loadComments() async {
        loading = true
        error = nil
        defer { loading = false }
        if appState.isDemoMode {
            comments = DemoDataProvider.comments(for: post.id)
            return
        }
        do {
            let response = try await api.comments(for: post.id)
            comments = response.comments
            if let serverViewer = response.viewer {
                viewer = serverViewer
                onViewerSaved(serverViewer)
            }
            onCountChange(response.commentCount)
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func submit() async {
        guard canSubmit, !submitting else { return }
        submitting = true
        error = nil
        defer { submitting = false }

        if appState.isDemoMode {
            let newComment = PostComment(
                id: UUID().uuidString.lowercased(),
                postId: post.id,
                author: appState.displayName.isEmpty ? "Du (Demo)" : appState.displayName,
                authorId: "demo-viewer",
                text: draftText.trimmingCharacters(in: .whitespacesAndNewlines),
                createdAt: Date(),
                own: true
            )
            comments.append(newComment)
            draftText = ""
            onCountChange(comments.count)
            SportyHaptics.impact(.light)
            return
        }

        do {
            if viewer == nil {
                let saved = try await api.saveCommunityProfile(name: displayName)
                viewer = saved
                appState.displayName = saved.name
                onViewerSaved(saved)
            }
            let created = try await api.addComment(postId: post.id, text: draftText)
            comments.append(created.comment)
            draftText = ""
            onCountChange(created.commentCount)
            SportyHaptics.impact(.light)
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func delete(_ comment: PostComment) async {
        guard deletingId == nil else { return }
        deletingId = comment.id
        error = nil
        defer { deletingId = nil }
        if appState.isDemoMode {
            comments.removeAll { $0.id == comment.id }
            onCountChange(comments.count)
            return
        }
        do {
            let result = try await api.deleteComment(postId: post.id, commentId: comment.id)
            comments.removeAll { $0.id == comment.id }
            onCountChange(result.commentCount)
        } catch {
            self.error = error.localizedDescription
        }
    }
}

// MARK: - Fixed DisplayNameSheet (Fixes UX-09: legible CTA, no title collision, nested safety sheet!)

private struct DisplayNameSheet: View {
    let title: String
    let subtitle: String
    let buttonTitle: String
    let accent: Color
    @Binding var name: String
    let error: String?
    let busy: Bool
    let onSubmit: () -> Void
    let onCancel: () -> Void

    @State private var safety = SportySafetyStore.shared
    @State private var showSafety = false

    private var canProceed: Bool {
        safety.hasAcceptedGuidelines && name.trimmingCharacters(in: .whitespacesAndNewlines).count >= 2
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    Text(subtitle)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)

                    VStack(alignment: .leading, spacing: 6) {
                        Text("Dein Anzeigename")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(.secondary)
                        TextField("z. B. Willem", text: $name)
                            .padding(14)
                            .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: SportyRadius.md, style: .continuous))
                            .disabled(busy)
                    }

                    VStack(alignment: .leading, spacing: 10) {
                        Toggle(isOn: $safety.hasAcceptedGuidelines) {
                            Text("Ich stimme den Sporty Community-Regeln zu (kein Spam, keine Belästigung).")
                                .font(.footnote)
                        }
                        .tint(accent)

                        Button {
                            showSafety = true
                        } label: {
                            Label("Community-Regeln & Datenschutz lesen", systemImage: "shield.lefthalf.filled")
                                .font(.footnote.weight(.semibold))
                                .foregroundStyle(accent)
                        }
                        .buttonStyle(.plain)
                    }
                    .padding(14)
                    .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: SportyRadius.md, style: .continuous))

                    if let error {
                        Text(error)
                            .font(.footnote)
                            .foregroundStyle(SportyTheme.danger)
                    }

                    SportyPrimaryButton(
                        title: busy ? "Wird gespeichert …" : buttonTitle,
                        tint: accent,
                        busy: busy,
                        disabled: !canProceed,
                        action: onSubmit
                    )
                }
                .padding(SportySpacing.lg)
            }
            .background(SportyTheme.background)
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(action: onCancel) {
                        Image(systemName: "xmark")
                    }
                    .disabled(busy)
                    .accessibilityLabel("Abbrechen")
                }
            }
            .sheet(isPresented: $showSafety) {
                SafetyAndInfoView(api: SportyAPI()) {}
            }
        }
    }
}

// MARK: - Team Theme Picker Sheet (Football & Basketball)

struct TeamThemePickerSheet: View {
    let sport: Sport
    @Environment(\.dismiss) private var dismiss
    @State private var appState = SportyAppState.shared

    var body: some View {
        NavigationStack {
            List {
                Section("Standard") {
                    Button {
                        SportyHaptics.selection()
                        appState.selectTeam(nil, for: sport)
                        dismiss()
                    } label: {
                        HStack {
                            Circle().fill(sport.tintColor).frame(width: 22, height: 22)
                            Text("Sporty \(sport.title) Standard")
                                .foregroundStyle(.primary)
                            Spacer()
                            if appState.selectedTeams[sport.rawValue] == nil {
                                Image(systemName: "checkmark").foregroundStyle(sport.tintColor)
                            }
                        }
                    }
                    .buttonStyle(.plain)
                }

                Section("Teamfarben für \(sport.title)") {
                    ForEach(TeamTheme.teams(for: sport)) { team in
                        Button {
                            SportyHaptics.selection()
                            appState.selectTeam(team.id, for: sport)
                            dismiss()
                        } label: {
                            HStack(spacing: 12) {
                                Circle()
                                    .fill(team.accentColor)
                                    .frame(width: 22, height: 22)
                                    .overlay(Circle().strokeBorder(Color.white.opacity(0.25), lineWidth: 1))
                                Text(team.name)
                                    .foregroundStyle(.primary)
                                Spacer()
                                if appState.selectedTeams[sport.rawValue] == team.id {
                                    Image(systemName: "checkmark").foregroundStyle(team.accentColor)
                                }
                            }
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            .navigationTitle("Team-Akzent wählen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Fertig") { dismiss() }
                }
            }
        }
    }
}

// MARK: - Reusable Retry Card & Demo Data Provider

struct RetryCard: View {
    let message: String
    var tint: Color = SportyBrand.accent
    let retry: () async -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Label(message, systemImage: "wifi.exclamationmark")
                .font(.subheadline)
                .foregroundStyle(.secondary)
            SportySecondaryButton(title: "Erneut versuchen", systemImage: "arrow.clockwise", tint: tint) {
                Task { await retry() }
            }
        }
        .padding(14)
        .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: SportyRadius.lg, style: .continuous))
    }
}

extension Post {
    init(demoId: String, author: String, authorId: String, sport: String, kind: String, text: String, createdAt: Date, likes: Int = 0, liked: Bool = false, commentCount: Int = 0, own: Bool = false, round: Invitation? = nil) {
        self.id = demoId
        self.author = author
        self.authorId = authorId
        self.sport = sport
        self.kind = kind
        self.text = text
        self.createdAt = createdAt
        self.round = round
        self.mediaUrl = nil
        self.likes = likes
        self.liked = liked
        self.commentCount = commentCount
        self.own = own
    }
}

enum DemoDataProvider {
    static func posts(for sport: Sport?) -> [Post] {
        let now = Date()
        let all: [Post] = [
            Post(demoId: "demo-1", author: "Lukas M.", authorId: "demo-lukas", sport: "tennis", kind: "invitation",
                 text: "Sandplatz-Doppel im Grunewald – entspanntes LK 14–18 Niveau, Bälle bringe ich mit.",
                 createdAt: now.addingTimeInterval(-3600 * 2), likes: 8, commentCount: 2,
                 round: Post.Invitation(id: "demo-round-1", title: "Doppel beim LTTC Rot-Weiß", venue: "LTTC „Rot-Weiß“ e. V.", startsAt: now.addingTimeInterval(3600 * 26), state: "scheduled", upcoming: true, openSpots: 2, isHost: false, myStatus: nil)),
            Post(demoId: "demo-2", author: "Samir K.", authorId: "demo-samir", sport: "bjj", kind: "text",
                 text: "Sonntag Open Mat in Schöneberg\nTrainingsform · Gi & No-Gi\nNiveau · Alle Gurte willkommen",
                 createdAt: now.addingTimeInterval(-3600 * 5), likes: 11, commentCount: 1),
            Post(demoId: "demo-3", author: "Hannah R.", authorId: "demo-hannah", sport: "laufen", kind: "question",
                 text: "Wer läuft morgen früh um 07:30 eine lockere 8 km Runde am Schlachtensee (ca. 5:30/km)?",
                 createdAt: now.addingTimeInterval(-3600 * 9), likes: 6, commentCount: 1),
            Post(demoId: "demo-4", author: "Noah B.", authorId: "demo-noah", sport: "basketball", kind: "text",
                 text: "3x3 Pickup am Gleisdreieck – super griffiger Court, noch 2 Plätze frei ab 18 Uhr.",
                 createdAt: now.addingTimeInterval(-3600 * 14), likes: 9, commentCount: 0),
            Post(demoId: "demo-5", author: "Tarik A.", authorId: "demo-tarik", sport: "fussball", kind: "text",
                 text: "7v7 Kleinfeld auf dem Tempelhofer Feld – Fairplay-Runde am Samstag Nachmittag.",
                 createdAt: now.addingTimeInterval(-3600 * 20), likes: 14, commentCount: 0),
        ]
        guard let sport else { return all }
        return all.filter { $0.sport == sport.rawValue }
    }

    static func comments(for postId: String) -> [PostComment] {
        let now = Date()
        return [
            PostComment(id: "demo-c1-\(postId)", postId: postId, author: "Mika", authorId: "demo-mika", text: "Klingt super – ich bin dabei!", createdAt: now.addingTimeInterval(-1800), own: false),
        ]
    }
}
