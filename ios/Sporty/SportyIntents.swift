import AppIntents
import Foundation
import Observation

@MainActor
@Observable
final class ShortcutHandoff {
    enum Destination: Equatable { case activity, createRound }
    static let shared = ShortcutHandoff()
    var destination: Destination?
    private init() {}
}

struct OpenRoundActivityIntent: AppIntent {
    static let title: LocalizedStringResource = "Rundenaktivität ansehen"
    static let description = IntentDescription("Zeigt deine Platzanfragen und Rückmeldungen.")
    static let openAppWhenRun = true

    @MainActor
    func perform() async throws -> some IntentResult {
        ShortcutHandoff.shared.destination = .activity
        return .result()
    }
}

struct PlanSportyRoundIntent: AppIntent {
    static let title: LocalizedStringResource = "Runde planen"
    static let description = IntentDescription("Öffnet das Formular für eine neue Runde.")
    static let openAppWhenRun = true

    @MainActor
    func perform() async throws -> some IntentResult {
        ShortcutHandoff.shared.destination = .createRound
        return .result()
    }
}

struct SportyShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: OpenRoundActivityIntent(),
            phrases: ["Zeige meine Rundenaktivität in \(.applicationName)"],
            shortTitle: "Rundenaktivität",
            systemImageName: "bell"
        )
        AppShortcut(
            intent: PlanSportyRoundIntent(),
            phrases: ["Plane eine Runde mit \(.applicationName)"],
            shortTitle: "Runde planen",
            systemImageName: "calendar.badge.plus"
        )
    }
}
