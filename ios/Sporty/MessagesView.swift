import SwiftUI

// MARK: - Private Messages Inbox (Strictly Separated from Public Comments)

struct MessagesInboxView: View {
    let api: SportyAPI
    let openPublicProfile: (String, String) -> Void

    @State private var appState = SportyAppState.shared
    @State private var conversations: [ConversationSummary] = []
    @State private var viewer: CommunityViewer?
    @State private var loading = true
    @State private var error: String?
    @State private var query = ""

    private var accent: Color { appState.effectiveAccent }

    private var filtered: [ConversationSummary] {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty else { return conversations }
        return conversations.filter {
            $0.name.localizedCaseInsensitiveContains(q) || $0.text.localizedCaseInsensitiveContains(q)
        }
    }

    var body: some View {
        List {
            Section {
                Label("Private Direktnachrichten sind nur für dich und dein Gegenüber sichtbar.", systemImage: "lock.fill")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }

            Section {
                HStack(spacing: 8) {
                    Image(systemName: "magnifyingglass")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                    TextField("Person oder Nachricht suchen", text: $query)
                        .textFieldStyle(.plain)
                        .font(.subheadline)
                    if !query.isEmpty {
                        Button {
                            query = ""
                        } label: {
                            Image(systemName: "xmark.circle.fill")
                                .foregroundStyle(.secondary)
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.vertical, 2)
            }

            if let error {
                Section {
                    RetryCard(message: error, tint: accent, retry: load)
                        .listRowInsets(EdgeInsets())
                        .listRowBackground(Color.clear)
                }
            }

            if loading && conversations.isEmpty {
                HStack {
                    Spacer()
                    ProgressView("Posteingang wird geladen …")
                    Spacer()
                }
                .listRowSeparator(.hidden)
            } else if filtered.isEmpty {
                ContentUnavailableView(
                    "Noch keine Nachrichten",
                    systemImage: "paperplane",
                    description: Text("Öffne im Feed ein Nutzerprofil und tippe auf „Nachricht“, um direkt zu schreiben.")
                )
                .listRowSeparator(.hidden)
            } else {
                Section("Unterhaltungen") {
                    ForEach(filtered) { item in
                        let unread = isUnread(item)
                        NavigationLink {
                            DirectChatView(
                                api: api,
                                peerId: item.id,
                                peerName: item.name,
                                openPublicProfile: openPublicProfile
                            )
                        } label: {
                            HStack(spacing: 12) {
                                SportyAvatarView(name: item.name, tint: accent, size: 46)
                                VStack(alignment: .leading, spacing: 3) {
                                    HStack {
                                        Text(item.name)
                                            .font(.subheadline.weight(unread ? .bold : .semibold))
                                            .foregroundStyle(.primary)
                                        Spacer()
                                        Text(item.createdAt.formatted(.relative(presentation: .named)))
                                            .font(.caption)
                                            .foregroundStyle(.secondary)
                                    }
                                    HStack(spacing: 6) {
                                        Text(item.own ? "Du: \(item.text)" : item.text)
                                            .font(.subheadline)
                                            .foregroundStyle(unread ? .primary : .secondary)
                                            .lineLimit(1)
                                        Spacer()
                                        if unread {
                                            Circle()
                                                .fill(accent)
                                                .frame(width: 9, height: 9)
                                        }
                                    }
                                }
                            }
                            .padding(.vertical, 4)
                        }
                    }
                }
            }
        }
        .listStyle(.insetGrouped)
        .navigationTitle("Nachrichten")
        .navigationBarTitleDisplayMode(.large)
        .safeAreaInset(edge: .bottom) { Color.clear.frame(height: 84) }
        .refreshable { await load() }
        .task(id: appState.isDemoMode) { await load() }
    }

    private func isUnread(_ item: ConversationSummary) -> Bool {
        guard !item.own else { return false }
        guard let lastRead = appState.readThreadDates[item.id] else { return true }
        return item.createdAt > lastRead
    }

    private func load() async {
        loading = true
        error = nil
        defer { loading = false }

        if appState.isDemoMode {
            let now = Date()
            conversations = [
                ConversationSummary(id: "demo-lukas", name: "Lukas M.", text: "Treffen wir uns 18:15 am Eingang vom LTTC?", createdAt: now.addingTimeInterval(-1200), own: false),
                ConversationSummary(id: "demo-samir", name: "Samir K.", text: "Klar, bringe einen zweiten Gürtel mit.", createdAt: now.addingTimeInterval(-7200), own: true),
            ]
            appState.unreadMessagesCount = conversations.filter { isUnread($0) }.count
            return
        }

        do {
            let response = try await api.conversations()
            viewer = response.viewer
            conversations = response.conversations
            appState.unreadMessagesCount = conversations.filter { isUnread($0) }.count
        } catch {
            self.error = error.localizedDescription
        }
    }
}

// MARK: - Direct 1:1 Chat View (iMessage-Inspired)

struct DirectChatView: View {
    let api: SportyAPI
    let peerId: String
    let peerName: String
    let openPublicProfile: (String, String) -> Void

    @State private var appState = SportyAppState.shared
    @State private var viewer: CommunityViewer?
    @State private var messages: [DirectMessage] = []
    @State private var loading = true
    @State private var error: String?
    @State private var draft = ""
    @State private var displayName = ""
    @State private var sending = false

    private var accent: Color { appState.effectiveAccent }

    private var canSend: Bool {
        let hasText = !draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        if viewer != nil || appState.isDemoMode { return hasText }
        return hasText && displayName.trimmingCharacters(in: .whitespacesAndNewlines).count >= 2
    }

    var body: some View {
        VStack(spacing: 0) {
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(spacing: 10) {
                        if let error {
                            RetryCard(message: error, tint: accent, retry: load)
                                .padding(.horizontal, SportySpacing.lg)
                        }

                        if loading && messages.isEmpty {
                            ProgressView("Unterhaltung wird geladen …")
                                .padding(.vertical, 48)
                        } else if messages.isEmpty {
                            ContentUnavailableView(
                                "Unterhaltung starten",
                                systemImage: "bubble.left.and.bubble.right",
                                description: Text("Schreibe \(peerName) eine private Nachricht.")
                            )
                            .padding(.top, 48)
                        } else {
                            ForEach(messages) { msg in
                                HStack {
                                    if msg.own { Spacer(minLength: 56) }
                                    VStack(alignment: msg.own ? .trailing : .leading, spacing: 3) {
                                        Text(msg.text)
                                            .font(.body)
                                            .foregroundStyle(msg.own ? Color.white : Color.primary)
                                            .padding(.horizontal, 14)
                                            .padding(.vertical, 10)
                                            .background(
                                                msg.own ? accent : SportyTheme.surface,
                                                in: RoundedRectangle(cornerRadius: 18, style: .continuous)
                                            )
                                        Text(msg.createdAt.formatted(date: .omitted, time: .shortened))
                                            .font(.caption2)
                                            .foregroundStyle(.secondary)
                                            .padding(.horizontal, 4)
                                    }
                                    if !msg.own { Spacer(minLength: 56) }
                                }
                                .id(msg.id)
                                .padding(.horizontal, SportySpacing.lg)
                            }
                        }
                    }
                    .padding(.vertical, 14)
                }
                .onChange(of: messages.count) { _, _ in
                    if let last = messages.last {
                        withAnimation(.easeOut(duration: 0.2)) {
                            proxy.scrollTo(last.id, anchor: .bottom)
                        }
                    }
                }
            }

            Divider()

            VStack(spacing: 8) {
                if viewer == nil && !appState.isDemoMode {
                    TextField("Dein Anzeigename", text: $displayName)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 9)
                        .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        .disabled(sending)
                }

                HStack(spacing: 10) {
                    TextField("Nachricht schreiben …", text: $draft, axis: .vertical)
                        .lineLimit(1...4)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 10)
                        .background(SportyTheme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                        .disabled(sending)

                    Button {
                        Task { await send() }
                    } label: {
                        Image(systemName: "arrow.up.circle.fill")
                            .font(.system(size: 32))
                            .foregroundStyle(canSend ? accent : Color.secondary.opacity(0.45))
                    }
                    .disabled(!canSend || sending)
                    .accessibilityLabel("Nachricht senden")
                }
            }
            .padding(.horizontal, SportySpacing.lg)
            .padding(.vertical, 10)
            .background(SportyTheme.background)
        }
        .background(SportyTheme.background)
        .navigationTitle(peerName)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button {
                    openPublicProfile(peerId, peerName)
                } label: {
                    SportyAvatarView(name: peerName, tint: accent, size: 30)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Profil von \(peerName) öffnen")
            }
        }
        .task {
            if displayName.isEmpty { displayName = appState.displayName }
            await load()
        }
    }

    private func load() async {
        loading = true
        error = nil
        defer { loading = false }

        if appState.isDemoMode || peerId.hasPrefix("demo-") {
            let now = Date()
            messages = [
                DirectMessage(id: "dm-1", text: "Hey! Bist du am Samstag beim Spielen dabei?", createdAt: now.addingTimeInterval(-3600), own: false),
                DirectMessage(id: "dm-2", text: "Ja klar, freue mich schon!", createdAt: now.addingTimeInterval(-1800), own: true),
            ]
            appState.markThreadRead(peerId: peerId)
            return
        }

        do {
            let response = try await api.messages(with: peerId)
            viewer = response.viewer
            messages = response.messages
            appState.markThreadRead(peerId: peerId)
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func send() async {
        guard canSend, !sending else { return }
        sending = true
        error = nil
        let outgoing = draft.trimmingCharacters(in: .whitespacesAndNewlines)
        draft = ""
        defer { sending = false }

        if appState.isDemoMode || peerId.hasPrefix("demo-") {
            messages.append(DirectMessage(id: UUID().uuidString.lowercased(), text: outgoing, createdAt: Date(), own: true))
            SportyHaptics.impact(.light)
            return
        }

        do {
            if viewer == nil {
                let saved = try await api.saveCommunityProfile(name: displayName)
                viewer = saved
                appState.displayName = saved.name
            }
            let sent = try await api.sendMessage(to: peerId, text: outgoing)
            messages.append(sent)
            appState.markThreadRead(peerId: peerId)
            SportyHaptics.impact(.light)
        } catch {
            draft = outgoing
            self.error = error.localizedDescription
        }
    }
}
