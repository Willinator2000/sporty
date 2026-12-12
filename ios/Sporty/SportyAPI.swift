import Foundation
import Observation

enum Sport: String, CaseIterable, Identifiable, Codable, Sendable {
    case tennis
    case bjj
    case fussball
    case laufen
    case basketball

    var id: String { rawValue }

    var title: String {
        switch self {
        case .tennis: "Tennis"
        case .bjj: "Brazilian Jiu-Jitsu"
        case .fussball: "Fußball"
        case .laufen: "Laufen"
        case .basketball: "Basketball"
        }
    }

    var shortTitle: String {
        switch self {
        case .tennis: "Tennis"
        case .bjj: "BJJ"
        case .fussball: "Fußball"
        case .laufen: "Laufen"
        case .basketball: "Basketball"
        }
    }

    var symbolName: String {
        switch self {
        case .tennis: "tennisball.fill"
        case .bjj: "figure.martial.arts"
        case .fussball: "soccerball"
        case .laufen: "figure.run"
        case .basketball: "basketball.fill"
        }
    }

    var defaultRoundTitle: String {
        switch self {
        case .tennis: "Tennisrunde"
        case .bjj: "BJJ Open Mat"
        case .fussball: "Fußballrunde"
        case .laufen: "Lauftreff"
        case .basketball: "Basketball-Pickup"
        }
    }

    var levelPlaceholder: String {
        switch self {
        case .tennis: "z. B. LK 18–22 oder Freizeit"
        case .bjj: "z. B. Weiß- bis Blaugurt, Gi / No-Gi"
        case .fussball: "z. B. Freizeit / Bolzplatz"
        case .laufen: "z. B. 5:30 min/km, 8 km"
        case .basketball: "z. B. 3x3 oder 5v5 Freiplatz"
        }
    }

    var accentRGB: (Double, Double, Double) {
        switch self {
        case .tennis: (0.77, 0.41, 0.26)
        case .bjj: (0.31, 0.42, 0.93)
        case .fussball: (0.0, 0.61, 0.45)
        case .laufen: (0.08, 0.69, 0.71)
        case .basketball: (0.87, 0.54, 0.20)
        }
    }

    static func displayName(for rawValue: String) -> String {
        if let known = Sport(rawValue: rawValue) { return known.title }
        return rawValue.replacingOccurrences(of: "custom:", with: "")
    }
}

enum RequestStatus: String, Decodable, Sendable {
    case pending, accepted, declined, withdrawn

    var title: String {
        switch self {
        case .pending: "Anfrage offen"
        case .accepted: "Du bist dabei"
        case .declined: "Anfrage abgelehnt"
        case .withdrawn: "Anfrage zurückgezogen"
        }
    }
}

enum RoundState: String, Decodable, Sendable {
    case scheduled, cancelled
}

struct Participation: Decodable, Identifiable, Sendable {
    let id: String
    let name: String
    let status: RequestStatus
}

struct Appointment: Decodable, Identifiable, Sendable {
    let id: String
    let startsAt: Date
    let venue: String
    let address: String
    let level: String
    let durationMinutes: Int
    let costCents: Int
    let openSpots: Int
    let state: RoundState

    var upcoming: Bool { state == .scheduled && startsAt > .now }
}

struct RoundDetails: Decodable, Sendable {
    struct Group: Decodable, Sendable {
        let id: String?
        let title: String
        let hostName: String
        let sport: Sport
    }

    let group: Group
    let round: Appointment
    let isHost: Bool
    let myRequest: Participation?
    let requests: [Participation]
    let nextRound: Appointment?
    let feedPostId: String?
}

struct RoundDashboard: Decodable, Sendable {
    struct Hosted: Decodable, Identifiable, Sendable {
        struct NextRound: Decodable, Identifiable, Sendable {
            let id: String
            let startsAt: Date
            let venue: String
            let pendingCount: Int
        }

        let id: String
        let title: String
        let sport: Sport
        let nextRound: NextRound?
    }

    struct Guest: Decodable, Identifiable, Sendable {
        let id: String
        let roundId: String
        let groupTitle: String
        let sport: Sport
        let venue: String
        let startsAt: Date
        let roundState: RoundState
        let status: RequestStatus

        var outcome: String { roundState == .cancelled ? "Runde abgesagt" : status.title }
    }

    let groups: [Hosted]
    let requests: [Guest]
}

struct CommunityViewer: Decodable, Sendable {
    let id: String
    let name: String
}

struct Post: Decodable, Identifiable, Sendable {
    struct Invitation: Decodable, Sendable {
        let id: String
        let title: String
        let venue: String
        let startsAt: Date
        let state: String?
        let upcoming: Bool?
        let openSpots: Int?
        let isHost: Bool?
        let myStatus: String?
    }

    let id: String
    let author: String
    let authorId: String
    let sport: String
    let kind: String
    let text: String
    let createdAt: Date
    let round: Invitation?
    let mediaUrl: String?
    var likes: Int
    var liked: Bool
    var commentCount: Int
    let own: Bool

    private enum CodingKeys: String, CodingKey {
        case id, author, authorId, sport, kind, text, createdAt, round, mediaUrl, likes, liked, commentCount, own
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decode(String.self, forKey: .id)
        author = try container.decode(String.self, forKey: .author)
        authorId = try container.decodeIfPresent(String.self, forKey: .authorId) ?? ""
        sport = try container.decode(String.self, forKey: .sport)
        kind = try container.decodeIfPresent(String.self, forKey: .kind) ?? "text"
        text = try container.decodeIfPresent(String.self, forKey: .text) ?? ""
        createdAt = try container.decode(Date.self, forKey: .createdAt)
        round = try container.decodeIfPresent(Invitation.self, forKey: .round)
        mediaUrl = try container.decodeIfPresent(String.self, forKey: .mediaUrl)
        likes = try container.decodeIfPresent(Int.self, forKey: .likes) ?? 0
        liked = try container.decodeIfPresent(Bool.self, forKey: .liked) ?? false
        commentCount = try container.decodeIfPresent(Int.self, forKey: .commentCount) ?? 0
        own = try container.decodeIfPresent(Bool.self, forKey: .own) ?? false
    }
}

enum ReportReason: String, CaseIterable, Identifiable, Encodable, Sendable {
    case spam
    case harassment
    case other

    var id: String { rawValue }

    var title: String {
        switch self {
        case .spam: "Spam oder Werbung"
        case .harassment: "Belästigung oder unangemessener Inhalt"
        case .other: "Sonstiger Verstoß"
        }
    }
}

struct BlockedProfile: Codable, Identifiable, Equatable, Hashable, Sendable {
    let id: String
    let name: String
}

struct BlocksResponse: Decodable, Sendable {
    let blocked: [BlockedProfile]
}

// MARK: - Public Profile, Messages, Live Venues, Accounts & Achievements Models

struct PublicProfileData: Decodable, Identifiable, Sendable {
    let id: String
    let name: String
    let showcase: [String]
}

struct ProfileStats: Decodable, Sendable {
    let postCount, followerCount, followingCount: Int
    let isFollowing, own, needsProfile: Bool
}

struct PublicProfileResponse: Decodable, Sendable {
    var stats: ProfileStats? = nil
    let profile: PublicProfileData
    let posts: [Post]
}

struct ConversationSummary: Decodable, Identifiable, Sendable {
    let id: String // peer id
    let name: String
    let text: String
    let createdAt: Date
    let own: Bool
}

struct ConversationsResponse: Decodable, Sendable {
    let viewer: CommunityViewer?
    let conversations: [ConversationSummary]
}

struct DirectMessage: Decodable, Identifiable, Sendable {
    let id: String
    let text: String
    let createdAt: Date
    let own: Bool
}

struct MessageThreadResponse: Decodable, Sendable {
    let viewer: CommunityViewer?
    let peer: CommunityViewer
    let messages: [DirectMessage]
}

struct SendMessageResponse: Decodable, Sendable {
    let message: DirectMessage
}

struct CreatePostResponse: Decodable, Sendable {
    let post: Post
}

struct AccountStatusResponse: Decodable, Sendable {
    struct AccountInfo: Decodable, Sendable {
        let id: String?
        let provider: String
    }
    struct Providers: Decodable, Sendable {
        let google: Bool
        let apple: Bool
    }
    let account: AccountInfo?
    let providers: Providers
}

struct AchievementsOverviewResponse: Decodable, Sendable {
    struct Claim: Decodable, Identifiable, Sendable {
        let id: String
        let badgeId: String
        let source: String
        let status: String
        let createdAt: Date
    }
    let claims: [Claim]
    let reviewer: Bool
    let showcase: [String]?
}

struct LiveVenueRecord: Decodable, Identifiable, Sendable {
    struct Booking: Decodable, Sendable {
        let href: String
        let label: String
    }
    let id: String
    let name: String
    let sports: [String]
    let city: String
    let district: String
    let address: String
    let position: [Double]
    let access: String
    let courtCount: Int?
    let description: String?
    let tags: [String]?
    let source: String?
    let booking: Booking?
    let verified: Bool?

    func toSportVenue() -> SportVenue? {
        guard position.count == 2 else { return nil }
        let parsedSports = sports.compactMap(Sport.init(rawValue:))
        guard !parsedSports.isEmpty else { return nil }
        let parsedAccess = VenueAccess(rawValue: access) ?? .club
        return SportVenue(
            id: id,
            name: name,
            sports: parsedSports,
            city: city,
            district: district,
            address: address,
            access: parsedAccess,
            description: description ?? "",
            bookingURL: booking.flatMap { URL(string: $0.href) },
            bookingLabel: booking?.label,
            latitude: position[0],
            longitude: position[1],
            courtCount: courtCount ?? 1,
            tags: tags ?? [],
            verified: verified ?? false
        )
    }
}

struct VenuesAPIResponse: Decodable, Sendable {
    let venues: [LiveVenueRecord]
    let total: Int
    let returned: Int
    let hasMore: Bool?
}

struct NextRoundPayload: Encodable, Sendable {
    let startsAt: Date
    let durationMinutes: Int
    let venue: String
    let address: String
    let level: String
    let capacity: Int
    let costCents: Int
}

struct FeedResponse: Decodable, Sendable {
    let posts: [Post]
    let viewer: CommunityViewer?
}

struct PostComment: Decodable, Identifiable, Sendable {
    let id: String
    let postId: String
    let author: String
    let authorId: String
    let text: String
    let createdAt: Date
    let own: Bool
}

struct CommentsResponse: Decodable, Sendable {
    let comments: [PostComment]
    let commentCount: Int
    let viewer: CommunityViewer?
}

struct CommentCreateResponse: Decodable, Sendable {
    let comment: PostComment
    let commentCount: Int
}

struct CommentDeleteResponse: Decodable, Sendable {
    let ok: Bool
    let commentCount: Int
}

struct LikeResponse: Decodable, Sendable {
    let likes: Int
    let liked: Bool
}

struct RoundDraft: Sendable {
    var sport: Sport = .tennis
    var title = ""
    var hostName = ""
    var venue = ""
    var address = ""
    var level = ""
    var startsAt = Date.now.addingTimeInterval(3600)
    var durationMinutes = 60
    var capacity = 3
    var costCents = 0

    var resolvedTitle: String {
        let trimmed = title.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.count >= 3 ? trimmed : sport.defaultRoundTitle
    }

    var resolvedLevel: String {
        let trimmed = level.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.count >= 2 ? trimmed : "Alle Niveaus"
    }

    var canSubmit: Bool {
        hostName.trimmingCharacters(in: .whitespacesAndNewlines).count >= 2 &&
        venue.trimmingCharacters(in: .whitespacesAndNewlines).count >= 2 &&
        address.trimmingCharacters(in: .whitespacesAndNewlines).count >= 3 &&
        startsAt > .now
    }

    func payload() -> RoundPayload {
        RoundPayload(
            sport: sport,
            title: resolvedTitle,
            hostName: hostName.trimmingCharacters(in: .whitespacesAndNewlines),
            venue: venue.trimmingCharacters(in: .whitespacesAndNewlines),
            address: address.trimmingCharacters(in: .whitespacesAndNewlines),
            level: resolvedLevel,
            startsAt: startsAt,
            durationMinutes: durationMinutes,
            capacity: capacity,
            costCents: costCents
        )
    }
}

struct RoundPayload: Encodable, Sendable {
    let sport: Sport
    let title: String
    let hostName: String
    let venue: String
    let address: String
    let level: String
    let startsAt: Date
    let durationMinutes: Int
    let capacity: Int
    let costCents: Int
}

struct CreateRoundPrefill: Equatable, Sendable {
    let sport: Sport
    let venue: String
    let address: String
    let bookingURL: URL?
    let bookingLabel: String?
}

enum RoundLink {
    private static let hosts = [
        "sporty-app.de",
        "www.sporty-app.de",
        "sporty-spielrunden.willem-anhuth.chatgpt.site",
    ]

    static func id(from url: URL) -> String? {
        let parts = url.path.split(separator: "/")
        if url.scheme == "sporty", url.host == "runde", parts.count == 1 {
            return UUID(uuidString: String(parts[0]))?.uuidString.lowercased()
        }
        guard url.scheme == "https", let host = url.host, hosts.contains(host),
              parts.count == 2, parts[0] == "r" else { return nil }
        return UUID(uuidString: String(parts[1]))?.uuidString.lowercased()
    }

    static func invitation(_ id: String) -> URL {
        SportyAPI.production.appendingPathComponent("r").appendingPathComponent(id)
    }

    static func post(_ id: String) -> URL {
        var components = URLComponents(url: SportyAPI.production.appendingPathComponent("app"), resolvingAgainstBaseURL: false)
        components?.queryItems = [URLQueryItem(name: "post", value: id)]
        return components?.url ?? SportyAPI.production.appendingPathComponent("app")
    }
}

struct SportyAPI: Sendable {
    static let production = URL(string: "https://sporty-app.de")!

    let baseURL: URL
    let session: URLSession

    init(baseURL: URL = Self.production, session: URLSession = .shared) {
        self.baseURL = baseURL
        self.session = session
    }

    private struct Failure: Decodable { let error: String }
    private struct Empty: Codable {}
    private struct Created: Decodable { let roundId: String }
    private struct GuestName: Encodable { let name: String }
    private struct ProfileResponse: Decodable { let viewer: CommunityViewer }
    private struct Decision: Encodable { let action: Action }
    private struct LikeBody: Encodable { let liked: Bool }
    private struct CommentBody: Encodable { let text: String }
    private struct ReportBody: Encodable { let reason: ReportReason }
    private struct BlockBody: Encodable { let profileId: String; let blocked: Bool }
    private struct CreatePostBody: Encodable {
        let sport: String
        let kind: String
        let text: String
        let image: String?
    }
    private struct SendMessageBody: Encodable { let recipientId: String; let text: String }
    private struct ShowcaseBody: Encodable { let badges: [String] }
    private struct OkResponse: Decodable { let ok: Bool }

    enum Action: String, Encodable { case accept, decline, withdraw }

    func dashboard() async throws -> RoundDashboard { try await get("me") }
    func details(_ id: String) async throws -> RoundDetails { try await get("rounds/\(id)") }

    func rankings() async throws -> RankingsDocument {
        try await get("rankings")
    }

    func feed(_ sport: Sport?, openRounds: Bool = false) async throws -> FeedResponse {
        var filter = sport.map { [URLQueryItem(name: "sport", value: $0.rawValue)] } ?? []
        if openRounds { filter.append(URLQueryItem(name: "rounds", value: "open")) }
        return try await get("community/feed", query: filter)
    }

    func create(_ draft: RoundDraft) async throws -> String {
        let result: Created = try await send("groups", body: draft.payload())
        return result.roundId
    }

    func requestSpot(_ id: String, name: String) async throws {
        let _: Empty = try await send("rounds/\(id)/requests", body: GuestName(name: name))
    }

    func decide(_ action: Action, round: String, request: String) async throws {
        let _: Empty = try await send("rounds/\(round)/requests/\(request)",
                                      method: "PATCH", body: Decision(action: action))
    }

    func cancel(_ id: String) async throws {
        let _: Empty = try await send("rounds/\(id)/cancel", body: Empty())
    }

    func shareRound(_ id: String) async throws {
        let _: Empty = try await send("community/rounds/\(id)/share", body: Empty())
    }

    func saveCommunityProfile(name: String) async throws -> CommunityViewer {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let response: ProfileResponse = try await send("community/profile", body: GuestName(name: trimmed))
        return response.viewer
    }

    func setLike(postId: String, liked: Bool) async throws -> LikeResponse {
        try await send("community/posts/\(postId)/like", method: "PATCH", body: LikeBody(liked: liked))
    }

    func comments(for postId: String, limit: Int = 50) async throws -> CommentsResponse {
        try await get("community/posts/\(postId)/comments",
                      query: [URLQueryItem(name: "limit", value: String(limit))])
    }

    func addComment(postId: String, text: String) async throws -> CommentCreateResponse {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        return try await send("community/posts/\(postId)/comments", body: CommentBody(text: trimmed))
    }

    func deleteComment(postId: String, commentId: String) async throws -> CommentDeleteResponse {
        var request = URLRequest(url: endpoint("community/posts/\(postId)/comments/\(commentId)"))
        request.httpMethod = "DELETE"
        request.setValue(baseURL.absoluteString, forHTTPHeaderField: "Origin")
        return try await perform(request)
    }

    func reportPost(postId: String, reason: ReportReason) async throws {
        let _: OkResponse = try await send("community/posts/\(postId)/report", body: ReportBody(reason: reason))
    }

    func setBlock(profileId: String, blocked: Bool) async throws {
        let _: OkResponse = try await send("community/blocks", body: BlockBody(profileId: profileId, blocked: blocked))
    }

    func blockedProfiles() async throws -> [BlockedProfile] {
        let response: BlocksResponse = try await get("community/blocks")
        return response.blocked
    }

    func createPost(sport: String, kind: String, text: String, jpegDataURL: String? = nil) async throws -> Post {
        let response: CreatePostResponse = try await send(
            "community/posts",
            body: CreatePostBody(sport: sport, kind: kind, text: text, image: jpegDataURL)
        )
        return response.post
    }

    func deletePost(postId: String) async throws {
        var request = URLRequest(url: endpoint("community/posts/\(postId)"))
        request.httpMethod = "DELETE"
        request.setValue(baseURL.absoluteString, forHTTPHeaderField: "Origin")
        let _: OkResponse = try await perform(request)
    }

    func publicProfile(id: String) async throws -> PublicProfileResponse {
        try await get("community/profiles/\(id)")
    }

    func setFollowing(id: String, following: Bool) async throws -> PublicProfileResponse {
        try await send("community/follows/\(id)", body: ["following": following])
    }

    func conversations() async throws -> ConversationsResponse {
        try await get("community/messages")
    }

    func messages(with peerId: String) async throws -> MessageThreadResponse {
        try await get("community/messages", query: [URLQueryItem(name: "with", value: peerId)])
    }

    func sendMessage(to peerId: String, text: String) async throws -> DirectMessage {
        let response: SendMessageResponse = try await send(
            "community/messages",
            body: SendMessageBody(recipientId: peerId, text: text.trimmingCharacters(in: .whitespacesAndNewlines))
        )
        return response.message
    }

    func scheduleNextRound(groupId: String, payload: NextRoundPayload) async throws -> String {
        let result: Created = try await send("groups/\(groupId)/rounds", body: payload)
        return result.roundId
    }

    func venues(
        city: String = "Berlin",
        sport: Sport? = nil,
        access: VenueAccess? = nil,
        query: String = "",
        limit: Int = 300
    ) async throws -> (venues: [SportVenue], total: Int) {
        var items = [
            URLQueryItem(name: "city", value: city),
            URLQueryItem(name: "limit", value: String(limit)),
        ]
        if let sport { items.append(URLQueryItem(name: "sport", value: sport.rawValue)) }
        if let access { items.append(URLQueryItem(name: "access", value: access.rawValue)) }
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        if !trimmed.isEmpty { items.append(URLQueryItem(name: "q", value: trimmed)) }
        let response: VenuesAPIResponse = try await get("venues", query: items)
        return (response.venues.compactMap { $0.toSportVenue() }, response.total)
    }

    func accountStatus() async throws -> AccountStatusResponse {
        try await get("account")
    }

    func signOutAccount() async throws {
        let _: Empty = try await send("account/sign-out", body: Empty())
    }

    func achievementsOverview() async throws -> AchievementsOverviewResponse {
        try await get("achievements")
    }

    func saveShowcase(badges: [String]) async throws {
        let _: Empty = try await send("achievements/showcase", method: "PUT", body: ShowcaseBody(badges: badges))
    }

    private func get<T: Decodable>(_ path: String, query: [URLQueryItem] = []) async throws -> T {
        try await perform(URLRequest(url: endpoint(path, query: query)))
    }

    private func send<T: Decodable>(_ path: String, method: String = "POST",
                                    body: some Encodable) async throws -> T {
        var request = URLRequest(url: endpoint(path))
        request.httpMethod = method
        request.setValue(baseURL.absoluteString, forHTTPHeaderField: "Origin")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        request.httpBody = try encoder.encode(body)
        return try await perform(request)
    }

    private func endpoint(_ path: String, query: [URLQueryItem] = []) -> URL {
        let url = baseURL.appendingPathComponent("api").appendingPathComponent(path)
        return query.isEmpty ? url : url.appending(queryItems: query)
    }

    private func perform<T: Decodable>(_ input: URLRequest) async throws -> T {
        if UserDefaults.standard.bool(forKey: "sporty.review.demoMode"), input.httpMethod != "GET" {
            throw SportyError.server("Im Demo-Modus sind Änderungen am Server deaktiviert.")
        }
        var request = input
        request.cachePolicy = .reloadIgnoringLocalCacheData
        request.timeoutInterval = 20
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        let (data, response) = try await session.data(for: request)
        guard let status = (response as? HTTPURLResponse)?.statusCode else { throw SportyError.unavailable }
        guard (200..<300).contains(status) else {
            let message = try? JSONDecoder().decode(Failure.self, from: data).error
            throw SportyError.server(message ?? "Sporty ist gerade nicht erreichbar.")
        }
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .custom { decoder in
            let container = try decoder.singleValueContainer()
            let text = try container.decode(String.self)
            if let date = try? Date.ISO8601FormatStyle(includingFractionalSeconds: true).parse(text) {
                return date
            }
            return try Date.ISO8601FormatStyle().parse(text)
        }
        do { return try decoder.decode(T.self, from: data) }
        catch { throw SportyError.unavailable }
    }
}

enum SportyError: LocalizedError {
    case unavailable
    case server(String)

    var errorDescription: String? {
        switch self {
        case .unavailable: "Sporty konnte die Antwort nicht laden."
        case .server(let message): message
        }
    }
}

/// Persists local UGC safety state (hidden/reported items, blocked authors, and guidelines consent)
/// so reporting and blocking work immediately even before creating a community display name,
/// while also synchronizing with `/api/community/blocks` and `/api/community/posts/:id/report`.
@Observable
@MainActor
final class SportySafetyStore {
    static let shared = SportySafetyStore()

    private enum Keys {
        static let hiddenPosts = "sporty.safety.hiddenPosts"
        static let hiddenComments = "sporty.safety.hiddenComments"
        static let blockedUsers = "sporty.safety.blockedUsers"
        static let guidelinesAccepted = "sporty.safety.guidelinesAccepted"
    }

    private let defaults: UserDefaults

    private(set) var hiddenPostIds: Set<String>
    private(set) var hiddenCommentIds: Set<String>
    private(set) var blockedUsers: [BlockedProfile]
    var hasAcceptedGuidelines: Bool {
        didSet { defaults.set(hasAcceptedGuidelines, forKey: Keys.guidelinesAccepted) }
    }

    private init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        self.hiddenPostIds = Set(defaults.stringArray(forKey: Keys.hiddenPosts) ?? [])
        self.hiddenCommentIds = Set(defaults.stringArray(forKey: Keys.hiddenComments) ?? [])
        if let data = defaults.data(forKey: Keys.blockedUsers),
           let decoded = try? JSONDecoder().decode([BlockedProfile].self, from: data) {
            self.blockedUsers = decoded
        } else {
            self.blockedUsers = []
        }
        self.hasAcceptedGuidelines = defaults.bool(forKey: Keys.guidelinesAccepted)
    }

    var blockedIds: Set<String> {
        Set(blockedUsers.map(\.id))
    }

    func isPostVisible(_ post: Post) -> Bool {
        if hiddenPostIds.contains(post.id) { return false }
        if !post.authorId.isEmpty && blockedIds.contains(post.authorId) { return false }
        return true
    }

    func isCommentVisible(_ comment: PostComment) -> Bool {
        if hiddenCommentIds.contains(comment.id) { return false }
        if !comment.authorId.isEmpty && blockedIds.contains(comment.authorId) { return false }
        return true
    }

    func hidePost(_ id: String) {
        hiddenPostIds.insert(id)
        defaults.set(Array(hiddenPostIds), forKey: Keys.hiddenPosts)
    }

    func hideComment(_ id: String) {
        hiddenCommentIds.insert(id)
        defaults.set(Array(hiddenCommentIds), forKey: Keys.hiddenComments)
    }

    func blockUser(id: String, name: String) {
        guard !id.isEmpty else { return }
        if !blockedUsers.contains(where: { $0.id == id }) {
            blockedUsers.append(BlockedProfile(id: id, name: name.isEmpty ? "Nutzer" : name))
            blockedUsers.sort { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }
            saveBlockedUsers()
        }
    }

    func unblockUser(id: String) {
        blockedUsers.removeAll { $0.id == id }
        saveBlockedUsers()
    }

    func mergeServerBlocks(_ serverBlocks: [BlockedProfile]) {
        var byId = Dictionary(uniqueKeysWithValues: blockedUsers.map { ($0.id, $0) })
        for entry in serverBlocks {
            byId[entry.id] = entry
        }
        blockedUsers = byId.values.sorted {
            $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending
        }
        saveBlockedUsers()
    }

    func clearHiddenContent() {
        hiddenPostIds.removeAll()
        hiddenCommentIds.removeAll()
        defaults.removeObject(forKey: Keys.hiddenPosts)
        defaults.removeObject(forKey: Keys.hiddenComments)
    }

    func resetLocalSession(for baseURL: URL) {
        if let cookies = HTTPCookieStorage.shared.cookies(for: baseURL) {
            for cookie in cookies {
                HTTPCookieStorage.shared.deleteCookie(cookie)
            }
        }
        clearHiddenContent()
        blockedUsers.removeAll()
        saveBlockedUsers()
        hasAcceptedGuidelines = false
    }

    private func saveBlockedUsers() {
        if let data = try? JSONEncoder().encode(blockedUsers) {
            defaults.set(data, forKey: Keys.blockedUsers)
        }
    }
}
