import SwiftUI

struct SportFeedView: View {
    let api: SportyAPI
    let openRound: (String) -> Void

    @State private var sport: Sport?
    @State private var posts: [Post]?
    @State private var error: String?

    var body: some View {
        List {
            Section {
                Picker("Sportart", selection: $sport) {
                    Text("Alle").tag(nil as Sport?)
                    ForEach(Sport.allCases) { Text($0.title).tag(Optional($0)) }
                }
                .pickerStyle(.segmented)
            }
            if let error { Section { RetryRow(message: error, retry: load) } }
            if let posts {
                if posts.isEmpty { Text("Hier gibt es gerade keine Beiträge.").foregroundStyle(.secondary) }
                ForEach(posts) { post in
                    VStack(alignment: .leading, spacing: 10) {
                        Text(post.author).font(.headline)
                        Text(Sport(rawValue: post.sport)?.title ?? post.sport.replacingOccurrences(of: "custom:", with: ""))
                            .font(.caption).foregroundStyle(.secondary)
                        if let media = post.mediaUrl, media.hasPrefix("/api/community/posts/"),
                           let url = URL(string: media, relativeTo: api.baseURL) {
                            AsyncImage(url: url) { image in
                                image.resizable().scaledToFit().accessibilityLabel("Beitragsfoto")
                            } placeholder: {
                                RoundedRectangle(cornerRadius: 12).fill(.quaternary)
                                    .aspectRatio(4 / 3, contentMode: .fit)
                            }
                            .clipShape(RoundedRectangle(cornerRadius: 12))
                        }
                        if let invitation = post.round {
                            Button { openRound(invitation.id) } label: {
                                RoundRow(title: invitation.title, sport: "Einladung", venue: invitation.venue,
                                         date: invitation.startsAt)
                            }
                        } else if !post.text.isEmpty {
                            Text(post.text)
                        }
                    }
                    .padding(.vertical, 8)
                }
            } else if error == nil {
                ProgressView("Beiträge werden geladen …")
            }
        }
        .navigationTitle("Feed")
        .task(id: sport) {
            posts = nil
            error = nil
            await load()
        }
        .refreshable { await load() }
    }

    private func load() async {
        let selection = sport
        do {
            let result = try await api.feed(selection)
            guard !Task.isCancelled, sport == selection else { return }
            posts = result
            error = nil
        } catch {
            if !Task.isCancelled && sport == selection { self.error = error.localizedDescription }
        }
    }
}
