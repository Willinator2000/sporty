import SwiftUI

struct SportFeedView: View {
    let api: SportyAPI
    @Binding var selectedSport: Sport?
    let openRound: (String) -> Void
    let openSafetyInfo: () -> Void

    @State private var safety = SportySafetyStore.shared
    @State private var posts: [Post]?
    @State private var viewer: CommunityViewer?
    @State private var error: String?
    @State private var safetyNotice: String?
    @State private var commentsPost: Post?
    @State private var pendingLikePost: Post?
    @State private var reportingPost: Post?
    @State private var blockingTarget: BlockedProfile?
    @State private var namePromptInput = ""
    @State private var namePromptError: String?
    @State private var savingName = false
    @State private var likeBusyId: String?

    private var visiblePosts: [Post]? {
        posts?.filter { safety.isPostVisible($0) }
    }

    var body: some View {
        List {
            Section {
                sportFilterBar
            }
            .listRowInsets(EdgeInsets(top: 6, leading: 16, bottom: 6, trailing: 16))
            .listRowBackground(Color.clear)
            .listRowSeparator(.hidden)

            if let safetyNotice {
                Section {
                    HStack(spacing: 10) {
                        Image(systemName: "checkmark.shield.fill")
                            .foregroundStyle(.green)
                        Text(safetyNotice)
                            .font(.footnote)
                            .foregroundStyle(.primary)
                        Spacer()
                        Button {
                            self.safetyNotice = nil
                        } label: {
                            Image(systemName: "xmark")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(.secondary)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("Hinweis schließen")
                    }
                    .padding(.vertical, 4)
                }
            }

            if let error {
                Section { RetryRow(message: error, retry: load) }
            }

            if let visiblePosts {
                if visiblePosts.isEmpty {
                    ContentUnavailableView(
                        "Noch keine Beiträge",
                        systemImage: selectedSport?.symbolName ?? "rectangle.stack",
                        description: Text("Für diesen Sport wurden gerade noch keine Beiträge geteilt.")
                    )
                    .listRowSeparator(.hidden)
                } else {
                    ForEach(visiblePosts) { post in
                        FeedPostRow(
                            post: post,
                            baseURL: api.baseURL,
                            likeBusy: likeBusyId == post.id,
                            onLike: { handleLikeTap(post) },
                            onComments: { commentsPost = post },
                            onReport: { reportingPost = post },
                            onBlock: {
                                if !post.authorId.isEmpty {
                                    blockingTarget = BlockedProfile(id: post.authorId, name: post.author)
                                }
                            },
                            onOpenRound: openRound
                        )
                        .listRowInsets(EdgeInsets(top: 12, leading: 0, bottom: 12, trailing: 0))
                    }
                }
            } else if error == nil {
                HStack {
                    Spacer()
                    ProgressView("Beiträge werden geladen …")
                    Spacer()
                }
                .padding(.vertical, 24)
                .listRowSeparator(.hidden)
            }
        }
        .listStyle(.plain)
        .navigationTitle(selectedSport?.title ?? "Sporty")
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button(action: openSafetyInfo) {
                    Label("Sicherheit & Info", systemImage: "shield.lefthalf.filled")
                }
            }
        }
        .task(id: selectedSport) {
            posts = nil
            error = nil
            await load()
        }
        .refreshable { await load() }
        .sheet(item: $commentsPost) { post in
            CommentsSheetView(
                api: api,
                post: post,
                initialViewer: viewer,
                onViewerSaved: { saved in viewer = saved },
                onCountChange: { count in updateCommentCount(postId: post.id, count: count) },
                onOpenSafetyInfo: openSafetyInfo
            )
            .presentationDetents([.medium, .large])
            .presentationDragIndicator(.visible)
        }
        .sheet(item: $pendingLikePost) { post in
            DisplayNameSheet(
                title: "Name für Gefällt mir",
                buttonTitle: "Speichern & liken",
                name: $namePromptInput,
                error: namePromptError,
                busy: savingName,
                onSubmit: { Task { await saveNameAndLike(post) } },
                onCancel: { pendingLikePost = nil },
                onOpenSafetyInfo: openSafetyInfo
            )
            .presentationDetents([.medium])
        }
        .confirmationDialog(
            "Beitrag melden",
            isPresented: Binding(
                get: { reportingPost != nil },
                set: { if !$0 { reportingPost = nil } }
            ),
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
            Text("Gemeldete Beiträge werden sofort für dich ausgeblendet.")
        }
        .alert(
            blockingTarget.map { "\($0.name) blockieren?" } ?? "Nutzer blockieren?",
            isPresented: Binding(
                get: { blockingTarget != nil },
                set: { if !$0 { blockingTarget = nil } }
            )
        ) {
            Button("Abbrechen", role: .cancel) { blockingTarget = nil }
            if let target = blockingTarget {
                Button("Blockieren", role: .destructive) {
                    Task { await block(target) }
                }
            }
        } message: {
            Text("Alle Beiträge und Kommentare dieser Person werden sofort ausgeblendet. Du kannst die Sperre jederzeit unter Sicherheit & Info aufheben.")
        }
    }

    private var sportFilterBar: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                Button {
                    selectedSport = nil
                } label: {
                    Text("Alle")
                        .font(.subheadline.weight(.semibold))
                        .padding(.horizontal, 14)
                        .padding(.vertical, 8)
                }
                .buttonStyle(.plain)
                .sportyGlassPill(selected: selectedSport == nil)

                ForEach(Sport.allCases) { item in
                    Button {
                        selectedSport = item
                    } label: {
                        Label(item.shortTitle, systemImage: item.symbolName)
                            .font(.subheadline.weight(.semibold))
                            .padding(.horizontal, 13)
                            .padding(.vertical, 8)
                    }
                    .buttonStyle(.plain)
                    .sportyGlassPill(selected: selectedSport == item, tint: item.tintColor)
                }
            }
            .padding(.vertical, 2)
        }
    }

    private func handleLikeTap(_ post: Post) {
        guard likeBusyId == nil else { return }
        if viewer == nil {
            namePromptError = nil
            pendingLikePost = post
            return
        }
        Task { await toggleLike(post) }
    }

    private func saveNameAndLike(_ post: Post) async {
        guard !savingName else { return }
        savingName = true
        namePromptError = nil
        defer { savingName = false }
        do {
            let saved = try await api.saveCommunityProfile(name: namePromptInput)
            viewer = saved
            pendingLikePost = nil
            await toggleLike(post)
        } catch {
            namePromptError = error.localizedDescription
        }
    }

    private func toggleLike(_ post: Post) async {
        likeBusyId = post.id
        defer { likeBusyId = nil }
        let targetLiked = !post.liked
        do {
            let response = try await api.setLike(postId: post.id, liked: targetLiked)
            if let index = posts?.firstIndex(where: { $0.id == post.id }) {
                posts?[index].liked = response.liked
                posts?[index].likes = response.likes
            }
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func updateCommentCount(postId: String, count: Int) {
        if let index = posts?.firstIndex(where: { $0.id == postId }) {
            posts?[index].commentCount = count
        }
    }

    private func report(_ post: Post, reason: ReportReason) async {
        reportingPost = nil
        safety.hidePost(post.id)
        guard viewer != nil else {
            safetyNotice = "Nur ausgeblendet. Zum Melden brauchst du ein Sporty-Profil."
            return
        }
        do {
            try await api.reportPost(postId: post.id, reason: reason)
            safetyNotice = "Beitrag gemeldet und ausgeblendet."
        } catch {
            safetyNotice = "Beitrag ausgeblendet. Die Meldung konnte nicht gesendet werden."
        }
    }

    private func block(_ target: BlockedProfile) async {
        blockingTarget = nil
        safety.blockUser(id: target.id, name: target.name)
        safetyNotice = "\(target.name) wurde blockiert. Beiträge und Kommentare wurden ausgeblendet."
        if viewer != nil {
            try? await api.setBlock(profileId: target.id, blocked: true)
        }
    }

    private func load() async {
        let selection = selectedSport
        do {
            let result = try await api.feed(selection)
            guard !Task.isCancelled, selectedSport == selection else { return }
            posts = result.posts
            viewer = result.viewer
            if result.viewer != nil, let serverBlocks = try? await api.blockedProfiles() {
                safety.mergeServerBlocks(serverBlocks)
            }
            error = nil
        } catch {
            if !Task.isCancelled && selectedSport == selection {
                self.error = error.localizedDescription
            }
        }
    }
}

private struct FeedPostRow: View {
    let post: Post
    let baseURL: URL
    let likeBusy: Bool
    let onLike: () -> Void
    let onComments: () -> Void
    let onReport: () -> Void
    let onBlock: () -> Void
    let onOpenRound: (String) -> Void

    private var knownSport: Sport? { Sport(rawValue: post.sport) }

    private var initials: String {
        let parts = post.author.split(whereSeparator: \.isWhitespace)
        let letters = parts.prefix(2).compactMap { $0.first }
        return letters.isEmpty ? "S" : String(letters).uppercased()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 11) {
                Circle()
                    .fill((knownSport?.tintColor ?? SportyBrand.accent).opacity(0.16))
                    .frame(width: 38, height: 38)
                    .overlay {
                        Text(initials)
                            .font(.caption.weight(.bold))
                            .foregroundStyle(knownSport?.tintColor ?? SportyBrand.accent)
                    }

                VStack(alignment: .leading, spacing: 2) {
                    Text(post.author)
                        .font(.subheadline.weight(.semibold))
                    HStack(spacing: 4) {
                        if let knownSport {
                            Image(systemName: knownSport.symbolName)
                                .font(.caption2)
                                .foregroundStyle(knownSport.tintColor)
                        }
                        Text("\(Sport.displayName(for: post.sport)) · \(post.createdAt.formatted(.relative(presentation: .named)))")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                }
                Spacer()

                if !post.own {
                    Menu {
                        Button(role: .destructive, action: onReport) {
                            Label("Beitrag melden", systemImage: "flag")
                        }
                        if !post.authorId.isEmpty {
                            Button(role: .destructive, action: onBlock) {
                                Label("\(post.author) blockieren", systemImage: "hand.raised")
                            }
                        }
                    } label: {
                        Image(systemName: "ellipsis")
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(.secondary)
                            .frame(width: 32, height: 32)
                            .contentShape(Rectangle())
                    }
                    .accessibilityLabel("Beitragsoptionen")
                }
            }
            .padding(.horizontal, 16)

            if let media = post.mediaUrl, media.hasPrefix("/api/community/posts/"),
               let url = URL(string: media, relativeTo: baseURL) {
                AsyncImage(url: url) { phase in
                    switch phase {
                    case .success(let image):
                        image
                            .resizable()
                            .scaledToFill()
                            .frame(maxWidth: .infinity)
                            .aspectRatio(4 / 5, contentMode: .fill)
                            .clipped()
                            .accessibilityLabel("Beitragsfoto")
                    default:
                        Rectangle()
                            .fill(.quaternary)
                            .aspectRatio(4 / 5, contentMode: .fit)
                    }
                }
            }

            if let invitation = post.round {
                Button {
                    onOpenRound(invitation.id)
                } label: {
                    RoundRow(
                        title: invitation.title,
                        sport: knownSport,
                        sportLabel: "Einladung · \(Sport.displayName(for: post.sport))",
                        venue: invitation.venue,
                        date: invitation.startsAt
                    )
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(12)
                    .background(Color.secondary.opacity(0.10), in: RoundedRectangle(cornerRadius: 16))
                }
                .buttonStyle(.plain)
                .padding(.horizontal, 16)
            } else if !post.text.isEmpty && post.mediaUrl == nil {
                Text(post.text)
                    .font(.body)
                    .padding(.horizontal, 16)
            }

            HStack(spacing: 18) {
                Button(action: onLike) {
                    HStack(spacing: 5) {
                        Image(systemName: post.liked ? "heart.fill" : "heart")
                            .foregroundStyle(post.liked ? Color.red : Color.primary)
                        if post.likes > 0 {
                            Text("\(post.likes)")
                                .font(.subheadline.monospacedDigit())
                                .foregroundStyle(.primary)
                        }
                    }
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
                                .font(.subheadline.monospacedDigit())
                                .foregroundStyle(.primary)
                        }
                    }
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Kommentare öffnen")

                ShareLink(item: RoundLink.post(post.id)) {
                    Image(systemName: "paperplane")
                        .foregroundStyle(.primary)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Beitrag teilen")

                Spacer()
            }
            .font(.title3)
            .padding(.horizontal, 16)
            .padding(.top, 2)

            if post.mediaUrl != nil && !post.text.isEmpty {
                Text(post.text)
                    .font(.subheadline)
                    .padding(.horizontal, 16)
            }
        }
    }
}

private struct CommentsSheetView: View {
    let api: SportyAPI
    let post: Post
    let initialViewer: CommunityViewer?
    let onViewerSaved: (CommunityViewer) -> Void
    let onCountChange: (Int) -> Void
    let onOpenSafetyInfo: () -> Void

    @Environment(\.dismiss) private var dismiss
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
                                .foregroundStyle(.green)
                        }
                    }

                    if let error {
                        Section {
                            Text(error).foregroundStyle(.red)
                        }
                    }

                    if loading {
                        Section {
                            ProgressView("Kommentare werden geladen …")
                        }
                    } else if visibleComments.isEmpty {
                        ContentUnavailableView(
                            "Noch keine Kommentare",
                            systemImage: "bubble.left.and.bubble.right",
                            description: Text("Schreibe den ersten öffentlichen Kommentar.")
                        )
                        .listRowSeparator(.hidden)
                    } else {
                        ForEach(visibleComments) { comment in
                            VStack(alignment: .leading, spacing: 4) {
                                HStack {
                                    Text(comment.author)
                                        .font(.subheadline.weight(.semibold))
                                    Text(comment.createdAt.formatted(.relative(presentation: .named)))
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                    Spacer()
                                    if comment.own {
                                        Button(role: .destructive) {
                                            Task { await delete(comment) }
                                        } label: {
                                            Image(systemName: "trash")
                                                .font(.caption)
                                        }
                                        .buttonStyle(.plain)
                                        .disabled(deletingId == comment.id)
                                        .accessibilityLabel("Kommentar löschen")
                                    } else {
                                        Menu {
                                            Button(role: .destructive) {
                                                safety.hideComment(comment.id)
                                                moderationNotice = "Kommentar auf diesem Gerät ausgeblendet."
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
                                                .frame(width: 28, height: 28)
                                                .contentShape(Rectangle())
                                        }
                                        .accessibilityLabel("Kommentaroptionen")
                                    }
                                }
                                Text(comment.text)
                                    .font(.body)
                            }
                            .padding(.vertical, 3)
                        }
                    }
                }
                .listStyle(.plain)

                Divider()

                VStack(spacing: 8) {
                    if !safety.hasAcceptedGuidelines {
                        Toggle(isOn: $safety.hasAcceptedGuidelines) {
                            Text("Community-Regeln akzeptieren (kein Spam, keine Belästigung).")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                        .tint(SportyBrand.accent)
                    }
                    if viewer == nil {
                        TextField("Dein Anzeigename", text: $displayName)
                            .textFieldStyle(.roundedBorder)
                            .disabled(submitting)
                    }
                    HStack(spacing: 8) {
                        TextField("Öffentlich kommentieren …", text: $draftText, axis: .vertical)
                            .lineLimit(1...4)
                            .textFieldStyle(.roundedBorder)
                            .disabled(submitting)

                        Button {
                            Task { await submit() }
                        } label: {
                            Image(systemName: "arrow.up.circle.fill")
                                .font(.title2)
                        }
                        .disabled(!canSubmit || submitting)
                        .accessibilityLabel("Kommentar senden")
                    }
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 10)
                .background(.background)
            }
            .navigationTitle("Kommentare")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button { dismiss() } label: { Image(systemName: "xmark") }
                        .accessibilityLabel("Schließen")
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        dismiss()
                        onOpenSafetyInfo()
                    } label: {
                        Image(systemName: "shield.lefthalf.filled")
                    }
                    .accessibilityLabel("Community-Regeln und Sicherheit")
                }
            }
            .alert(
                blockingCommentAuthor.map { "\($0.name) blockieren?" } ?? "Nutzer blockieren?",
                isPresented: Binding(
                    get: { blockingCommentAuthor != nil },
                    set: { if !$0 { blockingCommentAuthor = nil } }
                )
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
                await loadComments()
            }
        }
    }

    private var canSubmit: Bool {
        guard safety.hasAcceptedGuidelines else { return false }
        let hasText = !draftText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        if viewer != nil { return hasText }
        return hasText && displayName.trimmingCharacters(in: .whitespacesAndNewlines).count >= 2
    }

    private func blockAuthor(_ target: BlockedProfile) async {
        blockingCommentAuthor = nil
        safety.blockUser(id: target.id, name: target.name)
        moderationNotice = "\(target.name) wurde blockiert."
        if viewer != nil {
            try? await api.setBlock(profileId: target.id, blocked: true)
        }
    }

    private func loadComments() async {
        loading = true
        error = nil
        defer { loading = false }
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
        do {
            if viewer == nil {
                let saved = try await api.saveCommunityProfile(name: displayName)
                viewer = saved
                onViewerSaved(saved)
            }
            let created = try await api.addComment(postId: post.id, text: draftText)
            comments.append(created.comment)
            draftText = ""
            onCountChange(created.commentCount)
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func delete(_ comment: PostComment) async {
        guard deletingId == nil else { return }
        deletingId = comment.id
        error = nil
        defer { deletingId = nil }
        do {
            let result = try await api.deleteComment(postId: post.id, commentId: comment.id)
            comments.removeAll { $0.id == comment.id }
            onCountChange(result.commentCount)
        } catch {
            self.error = error.localizedDescription
        }
    }
}

private struct DisplayNameSheet: View {
    let title: String
    let buttonTitle: String
    @Binding var name: String
    let error: String?
    let busy: Bool
    let onSubmit: () -> Void
    let onCancel: () -> Void
    let onOpenSafetyInfo: () -> Void

    @State private var safety = SportySafetyStore.shared

    var body: some View {
        NavigationStack {
            Form {
                Section("Anzeigename in der Community") {
                    TextField("Dein Name", text: $name)
                        .disabled(busy)
                }
                Section {
                    Toggle(isOn: $safety.hasAcceptedGuidelines) {
                        Text("Ich stimme den Sporty Community-Regeln zu (kein Spam, keine Belästigung oder unangemessene Inhalte).")
                            .font(.footnote)
                    }
                    .tint(SportyBrand.accent)
                    Button("Community-Regeln & Datenschutz ansehen") {
                        onCancel()
                        onOpenSafetyInfo()
                    }
                    .font(.footnote)
                }
                if let error {
                    Section {
                        Text(error).foregroundStyle(.red)
                    }
                }
                Section {
                    Button(busy ? "Wird gespeichert …" : buttonTitle, action: onSubmit)
                        .buttonStyle(.borderedProminent)
                        .disabled(busy || !safety.hasAcceptedGuidelines || name.trimmingCharacters(in: .whitespacesAndNewlines).count < 2)
                }
            }
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Abbrechen", action: onCancel).disabled(busy)
                }
            }
        }
    }
}
