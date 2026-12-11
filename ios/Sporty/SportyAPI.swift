import Foundation

enum Sport: String, CaseIterable, Identifiable, Codable, Sendable {
    case tennis, bjj
    var id: String { rawValue }
    var title: String { self == .tennis ? "Tennis" : "Brazilian Jiu-Jitsu" }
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
        let title: String
        let hostName: String
        let sport: Sport
    }

    let group: Group
    let round: Appointment
    let isHost: Bool
    let myRequest: Participation?
    let requests: [Participation]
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

struct Post: Decodable, Identifiable, Sendable {
    struct Invitation: Decodable, Sendable {
        let id: String
        let title: String
        let venue: String
        let startsAt: Date
    }

    let id: String
    let author: String
    let sport: String
    let text: String
    let createdAt: Date
    let round: Invitation?
    let mediaUrl: String?
}

struct RoundDraft: Encodable, Sendable {
    var sport: Sport = .tennis
    var title = ""
    var hostName = ""
    var venue = ""
    var address = ""
    var level = "Alle Niveaus"
    var startsAt = Date.now.addingTimeInterval(3600)
    var durationMinutes = 60
    var capacity = 3
    var costCents = 0

    var canSubmit: Bool {
        title.trimmingCharacters(in: .whitespacesAndNewlines).count >= 3 &&
        hostName.trimmingCharacters(in: .whitespacesAndNewlines).count >= 2 &&
        venue.trimmingCharacters(in: .whitespacesAndNewlines).count >= 2 &&
        address.trimmingCharacters(in: .whitespacesAndNewlines).count >= 3 &&
        level.trimmingCharacters(in: .whitespacesAndNewlines).count >= 2 &&
        startsAt > .now
    }
}

enum RoundLink {
    private static let hosts = ["sporty-app.de", "www.sporty-app.de",
                                "sporty-spielrunden.willem-anhuth.chatgpt.site"]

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
    private struct Feed: Decodable { let posts: [Post] }
    private struct GuestName: Encodable { let name: String }
    private struct Decision: Encodable { let action: Action }

    enum Action: String, Encodable { case accept, decline, withdraw }

    func dashboard() async throws -> RoundDashboard { try await get("me") }
    func details(_ id: String) async throws -> RoundDetails { try await get("rounds/\(id)") }

    func feed(_ sport: Sport?) async throws -> [Post] {
        let filter = sport.map { [URLQueryItem(name: "sport", value: $0.rawValue)] } ?? []
        let result: Feed = try await get("community/feed", query: filter)
        return result.posts
    }

    func create(_ draft: RoundDraft) async throws -> String {
        let result: Created = try await send("groups", body: draft)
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
