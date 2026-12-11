import SwiftUI

struct SportFeedView: View {
    let api: SportyAPI
    @Binding var selectedSport: Sport?
    let openRound: (String) -> Void

    @State private var posts: [Post]?
    @State private var viewer: CommunityViewer?
    @State private var error: String?
    @State private var commentsPost: Post?
    @State private var pendingLikePost: Post?
    @State private var namePromptInput = ""
    @State private var namePromptError: String?
    @State private var savingName = false
    @State private var likeBusyId: String?

    var body: some View {
        List {
            Section {
                sportFilterBar
            }
            .listRowInsets(EdgeInsets(top: 6, leading: 16, bottom: 6, trailing: 16))
            .listRowBackground(Color.clear)
            .listRowSeparator(.hidden)

            if let error {
                Section { RetryRow(message: error, retry: load) }
            }

            if let posts {
                if posts.isEmpty {
                    ContentUnavailableView(
                        "Noch keine Beiträge",
                        systemImage: selectedSport?.symbolName ?? "rectangle.stack",
                        description: Text("Für diesen Sport wurden gerade noch keine Beiträge geteilt.")
                    )
                    .listRowSeparator(.hidden)
                } else {
                    ForEach(posts) { post in
                        FeedPostRow(
                            post: post,
                            baseURL: api.baseURL,
                            likeBusy: likeBusyId == post.id,
                            onLike: { handleLikeTap(post) },
                            onComments: { commentsPost = post },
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
                onCountChange: { count in updateCommentCount(postId: post.id, count: count) }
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
                onCancel: { pendingLikePost = nil }
            )
            .presentationDetents([.medium])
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

    private func load() async {
        let selection = selectedSport
        do {
            let result = try await api.feed(selection)
            guard !Task.isCancelled, selectedSport == selection else { return }
            posts = result.posts
            viewer = result.viewer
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

    @Environment(\.dismiss) private var dismiss
    @State private var viewer: CommunityViewer?
    @State private var comments: [PostComment] = []
    @State private var loading = true
    @State private var error: String?
    @State private var draftText = ""
    @State private var displayName = ""
    @State private var submitting = false
    @State private var deletingId: String?

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                List {
                    if let error {
                        Section {
                            Text(error).foregroundStyle(.red)
                        }
                    }

                    if loading {
                        Section {
                            ProgressView("Kommentare werden geladen …")
                        }
                    } else if comments.isEmpty {
                        ContentUnavailableView(
                            "Noch keine Kommentare",
                            systemImage: "bubble.left.and.bubble.right",
                            description: Text("Schreibe den ersten öffentlichen Kommentar.")
                        )
                        .listRowSeparator(.hidden)
                    } else {
                        ForEach(comments) { comment in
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
            }
            .task {
                viewer = initialViewer
                await loadComments()
            }
        }
    }

    private var canSubmit: Bool {
        let hasText = !draftText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        if viewer != nil { return hasText }
        return hasText && displayName.trimmingCharacters(in: .whitespacesAndNewlines).count >= 2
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

    var body: some View {
        NavigationStack {
            Form {
                Section("Anzeigename in der Community") {
                    TextField("Dein Name", text: $name)
                        .disabled(busy)
                }
                if let error {
                    Section {
                        Text(error).foregroundStyle(.red)
                    }
                }
                Section {
                    Button(busy ? "Wird gespeichert …" : buttonTitle, action: onSubmit)
                        .buttonStyle(.borderedProminent)
                        .disabled(busy || name.trimmingCharacters(in: .whitespacesAndNewlines).count < 2)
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
