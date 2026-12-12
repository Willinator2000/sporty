import Foundation
import Observation
import SwiftUI

enum SportyAppearance: String, CaseIterable, Identifiable, Codable, Sendable {
    case system
    case light
    case dark

    var id: String { rawValue }

    var title: String {
        switch self {
        case .system: "System"
        case .light: "Hell"
        case .dark: "Dunkel"
        }
    }

    var colorScheme: ColorScheme? {
        switch self {
        case .system: nil
        case .light: .light
        case .dark: .dark
        }
    }
}

enum TrainingKind: String, CaseIterable, Identifiable, Codable, Sendable {
    case training, match, competition, movement, recovery

    var id: String { rawValue }
    var title: String {
        switch self {
        case .training: "Training"
        case .match: "Spiel / Sparring"
        case .competition: "Wettkampf"
        case .movement: "Bewegung"
        case .recovery: "Regeneration"
        }
    }
    var icon: String {
        switch self {
        case .training: "figure.strengthtraining.traditional"
        case .match: "sportscourt"
        case .competition: "trophy"
        case .movement: "figure.run"
        case .recovery: "heart.circle"
        }
    }
}

struct TrainingLogEntry: Identifiable, Codable, Equatable, Sendable {
    let id: String
    var sport: Sport
    var kind: TrainingKind
    var title: String
    var date: Date
    var durationMinutes: Int
    var completed: Bool
    var notes: String
}

enum TrophyMaterialFinish: String, CaseIterable, Identifiable, Codable, Sendable {
    case chrome
    case sterlingSilver
    case gold
    case bronze
    case brushedMetal
    case malachite

    var id: String { rawValue }

    var title: String {
        switch self {
        case .chrome: "Poliertes Chrom"
        case .sterlingSilver: "Sterlingsilber"
        case .gold: "Gold"
        case .bronze: "Bronze"
        case .brushedMetal: "Gebürstetes Metall"
        case .malachite: "Malachit"
        }
    }
}

struct UserMilestone: Identifiable, Equatable, Sendable {
    let id: String
    let category: String // "medal", "trophy", "certificate"
    let shape: String
    let finish: TrophyMaterialFinish
    let title: String
    let subtitle: String
    let unlockHint: String
    let current: Int
    let target: Int
    let unlocked: Bool
    let earnedAt: Date?

    var progressRatio: Double {
        guard target > 0 else { return unlocked ? 1 : 0 }
        return min(1.0, Double(current) / Double(target))
    }
}

@Observable
@MainActor
final class SportyAppState {
    static let shared = SportyAppState()

    private enum Keys {
        static let displayName = "sporty.profile.displayName"
        static let username = "sporty.profile.username"
        static let bio = "sporty.profile.bio"
        static let city = "sporty.profile.city"
        static let favoriteSports = "sporty.profile.favoriteSports"
        static let sportLevels = "sporty.profile.sportLevels"
        static let selectedTeams = "sporty.profile.selectedTeams"
        static let savedPostIds = "sporty.profile.savedPostIds"
        static let followedAuthors = "sporty.profile.followedAuthors"
        static let pinnedTrophyIds = "sporty.profile.pinnedTrophyIds"
        static let milestoneEarnedDates = "sporty.profile.milestoneEarnedDates"
        static let trainingLog = "sporty.profile.trainingLog"
        static let readThreads = "sporty.messages.readThreads"
        static let onboardingDone = "sporty.onboarding.done"
        static let demoMode = "sporty.review.demoMode"
        static let appearance = "sporty.ui.appearance"
        static let selectedSport = "sporty.ui.selectedSport"
    }

    private let defaults: UserDefaults

    var displayName: String { didSet { defaults.set(displayName, forKey: Keys.displayName) } }
    var username: String { didSet { defaults.set(username, forKey: Keys.username) } }
    var bio: String { didSet { defaults.set(bio, forKey: Keys.bio) } }
    var city: String { didSet { defaults.set(city, forKey: Keys.city) } }
    var favoriteSports: [Sport] {
        didSet { defaults.set(favoriteSports.map(\.rawValue), forKey: Keys.favoriteSports) }
    }
    var sportLevels: [String: String] {
        didSet { defaults.set(sportLevels, forKey: Keys.sportLevels) }
    }
    var selectedTeams: [String: String] {
        didSet { defaults.set(selectedTeams, forKey: Keys.selectedTeams) }
    }
    var savedPostIds: Set<String> {
        didSet { defaults.set(Array(savedPostIds), forKey: Keys.savedPostIds) }
    }
    var followedAuthorIds: Set<String> {
        didSet { defaults.set(Array(followedAuthorIds), forKey: Keys.followedAuthors) }
    }
    var pinnedTrophyIds: [String] {
        didSet { defaults.set(pinnedTrophyIds, forKey: Keys.pinnedTrophyIds) }
    }
    var milestoneEarnedDates: [String: Date] {
        didSet { saveCodable(milestoneEarnedDates, key: Keys.milestoneEarnedDates) }
    }
    var trainingLog: [TrainingLogEntry] {
        didSet { saveCodable(trainingLog, key: Keys.trainingLog) }
    }
    var readThreadDates: [String: Date] {
        didSet { saveCodable(readThreadDates, key: Keys.readThreads) }
    }
    var hasCompletedOnboarding: Bool {
        didSet { defaults.set(hasCompletedOnboarding, forKey: Keys.onboardingDone) }
    }
    var isDemoMode: Bool {
        didSet { defaults.set(isDemoMode, forKey: Keys.demoMode) }
    }
    var appearance: SportyAppearance {
        didSet { defaults.set(appearance.rawValue, forKey: Keys.appearance) }
    }
    var activeSport: Sport? {
        didSet { defaults.set(activeSport?.rawValue, forKey: Keys.selectedSport) }
    }

    // Live cached snapshot from Feed/Rounds for cross-tab counts & milestone evaluation
    var hostedRoundsCount: Int = 0
    var activeRequestsCount: Int = 0
    var publishedPostsCount: Int = 0
    var unreadMessagesCount: Int = 0

    private init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        self.displayName = defaults.string(forKey: Keys.displayName) ?? ""
        self.username = defaults.string(forKey: Keys.username) ?? "sporty.gast"
        self.bio = defaults.string(forKey: Keys.bio) ?? ""
        self.city = defaults.string(forKey: Keys.city) ?? "Berlin"
        let rawSports = defaults.stringArray(forKey: Keys.favoriteSports) ?? ["tennis", "bjj"]
        let parsedSports = rawSports.compactMap(Sport.init(rawValue:))
        self.favoriteSports = parsedSports.isEmpty ? [.tennis, .bjj] : parsedSports
        self.sportLevels = (defaults.dictionary(forKey: Keys.sportLevels) as? [String: String]) ?? [:]
        self.selectedTeams = (defaults.dictionary(forKey: Keys.selectedTeams) as? [String: String]) ?? [:]
        self.savedPostIds = Set(defaults.stringArray(forKey: Keys.savedPostIds) ?? [])
        self.followedAuthorIds = Set(defaults.stringArray(forKey: Keys.followedAuthors) ?? [])
        self.pinnedTrophyIds = defaults.stringArray(forKey: Keys.pinnedTrophyIds) ?? ["milestone-first-round"]
        self.milestoneEarnedDates = Self.loadCodable([String: Date].self, defaults: defaults, key: Keys.milestoneEarnedDates) ?? [:]
        self.trainingLog = Self.loadCodable([TrainingLogEntry].self, defaults: defaults, key: Keys.trainingLog) ?? []
        self.readThreadDates = Self.loadCodable([String: Date].self, defaults: defaults, key: Keys.readThreads) ?? [:]
        self.hasCompletedOnboarding = defaults.bool(forKey: Keys.onboardingDone)
        self.isDemoMode = defaults.bool(forKey: Keys.demoMode)
        self.appearance = defaults.string(forKey: Keys.appearance).flatMap(SportyAppearance.init(rawValue:)) ?? .system
        self.activeSport = defaults.string(forKey: Keys.selectedSport).flatMap(Sport.init(rawValue:))
    }

    var effectiveAccent: Color {
        guard let sport = activeSport else { return SportyBrand.accent }
        return sport.resolvedTint(selectedTeamId: selectedTeams[sport.rawValue])
    }

    var activeTeamTheme: TeamTheme? {
        guard let sport = activeSport else { return nil }
        return TeamTheme.find(id: selectedTeams[sport.rawValue])
    }

    var resolvedHandle: String {
        let cleaned = username
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .lowercased()
            .replacingOccurrences(of: " ", with: ".")
        return cleaned.isEmpty ? "sporty.gast" : cleaned
    }

    func toggleSaved(postId: String) {
        if savedPostIds.contains(postId) {
            savedPostIds.remove(postId)
        } else {
            savedPostIds.insert(postId)
        }
    }

    func toggleFollow(authorId: String) {
        guard !authorId.isEmpty else { return }
        if followedAuthorIds.contains(authorId) {
            followedAuthorIds.remove(authorId)
        } else {
            followedAuthorIds.insert(authorId)
        }
    }

    func togglePinnedTrophy(id: String) {
        if let idx = pinnedTrophyIds.firstIndex(of: id) {
            pinnedTrophyIds.remove(at: idx)
        } else {
            if pinnedTrophyIds.count >= 3 { pinnedTrophyIds.removeFirst() }
            pinnedTrophyIds.append(id)
        }
    }

    func selectTeam(_ teamId: String?, for sport: Sport) {
        if let teamId {
            selectedTeams[sport.rawValue] = teamId
        } else {
            selectedTeams.removeValue(forKey: sport.rawValue)
        }
    }

    func markThreadRead(peerId: String, at date: Date = .now) {
        readThreadDates[peerId] = date
    }

    func addTrainingEntry(_ entry: TrainingLogEntry) {
        trainingLog.insert(entry, at: 0)
    }

    func toggleTrainingComplete(id: String) {
        guard let idx = trainingLog.firstIndex(where: { $0.id == id }) else { return }
        trainingLog[idx].completed.toggle()
    }

    func deleteTrainingEntry(id: String) {
        trainingLog.removeAll { $0.id == id }
    }

    func evaluateMilestones() -> [UserMilestone] {
        let totalRounds = hostedRoundsCount + activeRequestsCount + (isDemoMode ? 2 : 0)
        let hosted = hostedRoundsCount + (isDemoMode ? 1 : 0)
        let posts = publishedPostsCount + (isDemoMode ? 1 : 0)
        let doneWorkouts = trainingLog.filter(\.completed).count + (isDemoMode ? 2 : 0)
        let levelsSet = sportLevels.values.filter { !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }.count
        let sportsCount = favoriteSports.count

        struct Spec {
            let id, cat, shape: String
            let finish: TrophyMaterialFinish
            let title, subtitle, hint: String
            let current, target: Int
        }

        let specs: [Spec] = [
            Spec(id: "milestone-first-round", cat: "medal", shape: "gamification-medal", finish: .chrome,
                 title: "Erste Spielrunde", subtitle: "Aktiv auf dem Platz oder der Matte",
                 hint: "Erstelle eine Runde oder frage einen Platz an.", current: totalRounds, target: 1),
            Spec(id: "milestone-host-cup", cat: "trophy", shape: "host-trophy", finish: .gold,
                 title: "Gastgeber-Pokal", subtitle: "Bringt die lokale Community zusammen",
                 hint: "Organisiere mindestens 3 eigene Spielrunden.", current: hosted, target: 3),
            Spec(id: "milestone-multisport", cat: "medal", shape: "ibjjf-medal", finish: .sterlingSilver,
                 title: "Multi-Sport-Athlet", subtitle: "In mehreren Sportwelten zuhause",
                 hint: "Wähle mindestens 3 Sportarten in deinem Profil.", current: sportsCount, target: 3),
            Spec(id: "milestone-community-voice", cat: "medal", shape: "marathon-medal", finish: .bronze,
                 title: "Community-Stimme", subtitle: "Teilt Eindrücke & Einladungen im Feed",
                 hint: "Veröffentliche deinen ersten Beitrag im Feed.", current: posts, target: 1),
            Spec(id: "milestone-training-streak", cat: "trophy", shape: "cup", finish: .brushedMetal,
                 title: "Trainings-Serie", subtitle: "Konstant aktiv Woche für Woche",
                 hint: "Schließe 5 Trainingseinheiten im Aktivitätslog ab.", current: doneWorkouts, target: 5),
            Spec(id: "milestone-verified-level", cat: "certificate", shape: "certificate", finish: .malachite,
                 title: "Sporty Profil-Zertifikat", subtitle: "Vollständige sportliche Identität",
                 hint: "Hinterlege dein Niveau für mindestens 2 Sportarten.", current: levelsSet, target: 2),
        ]

        var earned = milestoneEarnedDates
        var changed = false
        let results = specs.map { spec -> UserMilestone in
            let previouslyEarned = earned[spec.id]
            let isNowUnlocked = previouslyEarned != nil || spec.current >= spec.target
            if isNowUnlocked && previouslyEarned == nil {
                earned[spec.id] = Date()
                changed = true
            }
            return UserMilestone(
                id: spec.id,
                category: spec.cat,
                shape: spec.shape,
                finish: spec.finish,
                title: spec.title,
                subtitle: spec.subtitle,
                unlockHint: spec.hint,
                current: min(spec.current, spec.target),
                target: spec.target,
                unlocked: isNowUnlocked,
                earnedAt: earned[spec.id]
            )
        }
        if changed {
            milestoneEarnedDates = earned
        }
        return results
    }

    func resetProfileData() {
        displayName = ""
        username = "sporty.gast"
        bio = ""
        city = "Berlin"
        favoriteSports = [.tennis, .bjj]
        sportLevels = [:]
        selectedTeams = [:]
        savedPostIds = []
        followedAuthorIds = []
        pinnedTrophyIds = ["milestone-first-round"]
        milestoneEarnedDates = [:]
        trainingLog = []
        readThreadDates = [:]
        isDemoMode = false
    }

    private func saveCodable<T: Encodable>(_ value: T, key: String) {
        if let data = try? JSONEncoder().encode(value) {
            defaults.set(data, forKey: key)
        }
    }

    private static func loadCodable<T: Decodable>(_ type: T.Type, defaults: UserDefaults, key: String) -> T? {
        guard let data = defaults.data(forKey: key) else { return nil }
        return try? JSONDecoder().decode(type, from: data)
    }
}
