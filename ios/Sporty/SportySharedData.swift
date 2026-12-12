import Foundation

// MARK: - Rankings (shared/rankings.json)

struct RankingsDocument: Decodable, Sendable {
    let schemaVersion: Int
    let sports: [String: [RankingBoard]]
}

struct RankingBoard: Decodable, Identifiable, Sendable {
    struct Row: Decodable, Identifiable, Sendable {
        let name: String
        let club: String?
        let points: Double?

        var id: String { "\(name)-\(club ?? "")-\(points ?? 0)" }
    }

    let id: String
    let label: String
    let category: String
    let organisation: String
    let source: String
    let href: String
    let fetchMode: String?
    let metricLabel: String?
    let date: String?
    let updatedAt: String?
    private let rows: [Row]?
    var entries: [Row] { rows ?? [] }

    var sourceLabel: String {
        if let date { return "\(source) · Stand \(date)" }
        if let updatedAt, let day = updatedAt.split(separator: "T").first {
            return "\(source) · Stand \(day.split(separator: "-").reversed().joined(separator: "."))"
        }
        return source
    }

    func ranks(matching query: String) -> [Int] {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
        if q.isEmpty || [label, category, organisation, id].contains(where: { $0.localizedStandardContains(q) }) {
            return Array(entries.indices)
        }
        return entries.indices.filter { index in
            let row = entries[index]
            return row.name.localizedStandardContains(q) || row.club?.localizedStandardContains(q) == true
        }
    }

    var url: URL? { URL(string: href) }
}

// MARK: - Tournaments (shared/tournaments.json)

struct TournamentsDocument: Decodable, Sendable {
    let schemaVersion: Int
    let tournaments: [TournamentItem]
}

struct TournamentItem: Decodable, Identifiable, Sendable {
    let id: String
    let sport: String
    let title: String
    let subtitle: String
    let location: String
    let startDate: String
    let endDate: String
    let status: String
    let source: String
    let href: String
    let fetchMode: String?
    let updatedAt: String?

    var url: URL? { URL(string: href) }

    var computedStatus: String {
        let fmt = DateFormatter()
        fmt.calendar = Calendar(identifier: .gregorian)
        fmt.timeZone = TimeZone(identifier: "Europe/Berlin")
        fmt.dateFormat = "yyyy-MM-dd"
        let today = fmt.string(from: Date())
        if today >= startDate && today <= endDate { return "live" }
        if today < startDate { return "upcoming" }
        return "completed"
    }

    var statusLabel: String {
        switch computedStatus {
        case "live": "Live"
        case "upcoming": "Anstehend"
        default: "Beendet"
        }
    }
}

// MARK: - Historical Trophies (shared/trophies.json)

struct HistoricalTrophiesDocument: Decodable, Sendable {
    let schemaVersion: Int
    let minYear: Int
    let maxYear: Int
    let competitions: [HistoricalCompetition]
}

struct HistoricalCompetition: Decodable, Identifiable, Sendable {
    let id: String
    let sport: String
    let title: String
    let division: String
    let original: String
    let shape: String
    let cadence: String
    let source: String
    let host: String
    let reference: String
    let editions: [HistoricalEdition]

    var referenceURL: URL? { URL(string: reference) }

    var defaultFinish: TrophyMaterialFinish {
        switch shape {
        case "world-cup", "larry-obrien", "wimbledon-men", "host-trophy": .gold
        case "meisterschale", "ucl", "ao-men", "ao-women", "rg-men", "rg-women", "wimbledon-women", "us-men", "us-women": .sterlingSilver
        case "ibjjf-medal", "pan-medal": .chrome
        case "marathon-medal": .bronze
        case "certificate": .malachite
        default: .brushedMetal
        }
    }
}

struct HistoricalEdition: Decodable, Identifiable, Sendable {
    let year: Int
    let status: String
    let winner: String?
    let detail: String?
    let note: String?
    let source: String
    let host: String
    let reference: String

    var id: Int { year }
    var referenceURL: URL? { URL(string: reference) }
}

// MARK: - Sport Catalog (shared/sport-groups.json)

struct SportCatalogEntry: Identifiable, Hashable, Sendable {
    let id: String
    let label: String
    let group: String
    let aliases: String
}

// MARK: - Curated Equipment, Trainers & Secondhand Market (matches src/discoveryData.ts & src/Discover.tsx)

struct EquipmentCatalogItem: Identifiable, Sendable {
    let id: String
    let sport: Sport
    let name: String
    let category: String
    let description: String
    let vendor: String
    let href: URL
    let symbol: String
}

struct CoachCatalogItem: Identifiable, Sendable {
    let id: String
    let sport: Sport
    let name: String
    let district: String
    let specialty: String
    let format: String
}

struct MarketplaceListing: Identifiable, Sendable {
    let id: String
    let sport: Sport
    let title: String
    let condition: String
    let priceEuro: Int
    let district: String
    let seller: String
}

// MARK: - Bundle Loader

enum SportySharedCatalog {
    static let rankings: [String: [RankingBoard]] = {
        guard let url = Bundle.main.url(forResource: "rankings", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let doc = try? JSONDecoder().decode(RankingsDocument.self, from: data) else {
            return [:]
        }
        return doc.sports
    }()

    static let tournaments: [TournamentItem] = {
        guard let url = Bundle.main.url(forResource: "tournaments", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let doc = try? JSONDecoder().decode(TournamentsDocument.self, from: data) else {
            return []
        }
        return doc.tournaments
    }()

    static let historicalTrophies: [HistoricalCompetition] = {
        guard let url = Bundle.main.url(forResource: "trophies", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let doc = try? JSONDecoder().decode(HistoricalTrophiesDocument.self, from: data) else {
            return []
        }
        return doc.competitions
    }()

    static let sportCatalog: [SportCatalogEntry] = {
        struct RawEntry: Decodable {
            let label: String
            let aliases: String?
        }
        guard let url = Bundle.main.url(forResource: "sport-groups", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let dict = try? JSONDecoder().decode([String: [String: RawEntry]].self, from: data) else {
            return Sport.allCases.map { SportCatalogEntry(id: $0.rawValue, label: $0.title, group: "Kernsportarten", aliases: "") }
        }
        var items: [SportCatalogEntry] = []
        for (group, entries) in dict.sorted(by: { $0.key < $1.key }) {
            for (slug, raw) in entries.sorted(by: { $0.value.label < $1.value.label }) {
                items.append(SportCatalogEntry(id: slug, label: raw.label, group: group, aliases: raw.aliases ?? ""))
            }
        }
        return items
    }()

    static let equipment: [EquipmentCatalogItem] = [
        EquipmentCatalogItem(id: "tennis-racket", sport: .tennis, name: "Essential Tennisschläger", category: "Schläger",
                             description: "Besaiteter Freizeitschläger für erwachsene Einsteiger.", vendor: "Decathlon",
                             href: URL(string: "https://www.decathlon.de/p/tennisschlager-erwachsene-essential-grau-blau/347893/c364m8808879")!, symbol: "tennis.racket"),
        EquipmentCatalogItem(id: "tennis-balls", sport: .tennis, name: "Artengo TB160 · 3 Stück", category: "Tennisbälle",
                             description: "Drucklose Trainingsbälle für den Einstieg auf Sand & Hartplatz.", vendor: "Decathlon",
                             href: URL(string: "https://www.decathlon.de/p/tennisbaelle-tb160-3-gelb/327414/m8600512")!, symbol: "tennisball.fill"),
        EquipmentCatalogItem(id: "tennis-clay-shoe", sport: .tennis, name: "ASICS GEL-DEDICATE 9 CLAY", category: "Sandplatzschuhe",
                             description: "Tennisschuh mit Sandplatzprofil und seitlicher Stabilität.", vendor: "ASICS",
                             href: URL(string: "https://www.asics.com/de/de-de/gel-dedicate-9-clay/p/1042A314-101.html")!, symbol: "shoe.2.fill"),
        EquipmentCatalogItem(id: "bjj-gi", sport: .bjj, name: "Outshock BJJ-Gi 500", category: "Gi",
                             description: "Robuster Trainings-Gi für Einsteiger und regelmäßiges Rollen.", vendor: "Decathlon",
                             href: URL(string: "https://www.decathlon.de/p/bjj-anzug-gi-500-erwachsene-weiss/335017/c382m8654450")!, symbol: "tshirt.fill"),
        EquipmentCatalogItem(id: "bjj-rashguard", sport: .bjj, name: "No-Gi Rashguard Langarm", category: "No-Gi",
                             description: "Eng anliegendes Funktionsshirt für Grappling und Open Mats.", vendor: "Venum",
                             href: URL(string: "https://euro.venum.com/de/collections/bjj-rashguards")!, symbol: "figure.martial.arts"),
        EquipmentCatalogItem(id: "fussball-ball", sport: .fussball, name: "Matchball FIFA Quality Pro", category: "Spielball",
                             description: "Thermogeklebter Spielball für Rasen und Kunstrasen.", vendor: "Decathlon",
                             href: URL(string: "https://www.decathlon.de/alle-sportarten-a-z/fussball/fussbaelle")!, symbol: "soccerball"),
        EquipmentCatalogItem(id: "laufen-shoe", sport: .laufen, name: "Daily Trainer Laufschuh", category: "Laufschuhe",
                             description: "Ausgewogene Dämpfung für 5K, 10K und Tempoläufe im Park.", vendor: "ASICS",
                             href: URL(string: "https://www.asics.com/de/de-de/running-shoes/c/as10200000/")!, symbol: "figure.run"),
        EquipmentCatalogItem(id: "bball-ball", sport: .basketball, name: "Outdoor Grip Basketball Gr. 7", category: "Basketball",
                             description: "Abriebfeste Oberfläche für Berliner Freiplätze (3x3 & 5v5).", vendor: "Decathlon",
                             href: URL(string: "https://www.decathlon.de/alle-sportarten-a-z/basketball/basketbaelle")!, symbol: "basketball.fill"),
    ]

    static let coaches: [CoachCatalogItem] = [
        CoachCatalogItem(id: "coach-jana", sport: .tennis, name: "Jana · Tennis-Coaching", district: "Grunewald / Mitte",
                         specialty: "Technik-Check, Aufschlag & Matchtaktik (LK 12–23)", format: "Einzel & 2er-Gruppe"),
        CoachCatalogItem(id: "coach-mika", sport: .bjj, name: "Mika · Grappling-Coaching", district: "Kreuzberg",
                         specialty: "Guard Retention, Takedowns & No-Gi Grundlagen", format: "Privat & Kleingruppe"),
        CoachCatalogItem(id: "coach-tarik", sport: .fussball, name: "Tarik · Kleinfeld-Technik", district: "Prenzlauer Berg",
                         specialty: "Erster Kontakt, Passspiel & Athletik", format: "Kleingruppe"),
        CoachCatalogItem(id: "coach-nina", sport: .laufen, name: "Nina · Lauf- & Pace-Coaching", district: "Tiergarten",
                         specialty: "5K/10K-Pace, Laufökonomie & Halbmarathon-Aufbau", format: "Laufgruppe & 1:1"),
        CoachCatalogItem(id: "coach-devon", sport: .basketball, name: "Devon · Shooting & 3x3", district: "Friedrichshain",
                         specialty: "Wurfmechanik, Footwork & Pickup-Spacing", format: "Freiplatz & Halle"),
    ]

    static let marketplace: [MarketplaceListing] = [
        MarketplaceListing(id: "mkt-1", sport: .tennis, title: "Babolat Pure Drive (Griff 3, frisch besaitet)", condition: "Sehr gut", priceEuro: 115, district: "Charlottenburg", seller: "Lukas"),
        MarketplaceListing(id: "mkt-2", sport: .bjj, title: "Tatami Nova Gi A2 (Weiß, wenig getragen)", condition: "Gut", priceEuro: 55, district: "Kreuzberg", seller: "Samir"),
        MarketplaceListing(id: "mkt-3", sport: .basketball, title: "Spalding TF-1000 Indoor/Outdoor Gr. 7", condition: "Wie neu", priceEuro: 35, district: "Friedrichshain", seller: "Noah"),
        MarketplaceListing(id: "mkt-4", sport: .laufen, title: "Garmin Forerunner 255 GPS-Laufuhr", condition: "Sehr gut", priceEuro: 175, district: "Prenzlauer Berg", seller: "Hannah"),
    ]
}
