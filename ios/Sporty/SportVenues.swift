import CoreLocation
import Foundation

enum VenueAccess: String, CaseIterable, Identifiable, Sendable {
    case free, club, bookable

    var id: String { rawValue }

    var title: String {
        switch self {
        case .free: "Kostenlos"
        case .club: "Verein"
        case .bookable: "Buchbar"
        }
    }
}

struct SportVenue: Identifiable, Hashable, Sendable {
    let id: String
    let name: String
    let sports: [Sport]
    let city: String
    let district: String
    let address: String
    let access: VenueAccess
    let description: String
    let bookingURL: URL?
    let bookingLabel: String?
    let latitude: Double
    let longitude: Double
    let courtCount: Int
    let tags: [String]
    let verified: Bool

    init(
        id: String,
        name: String,
        sports: [Sport],
        city: String = "Berlin",
        district: String,
        address: String,
        access: VenueAccess,
        description: String,
        bookingURL: URL? = nil,
        bookingLabel: String? = nil,
        latitude: Double,
        longitude: Double,
        courtCount: Int = 1,
        tags: [String] = [],
        verified: Bool = true
    ) {
        self.id = id
        self.name = name
        self.sports = sports
        self.city = city
        self.district = district
        self.address = address
        self.access = access
        self.description = description
        self.bookingURL = bookingURL
        self.bookingLabel = bookingLabel
        self.latitude = latitude
        self.longitude = longitude
        self.courtCount = courtCount
        self.tags = tags
        self.verified = verified
    }

    var coordinate: CLLocationCoordinate2D {
        CLLocationCoordinate2D(latitude: latitude, longitude: longitude)
    }

    func distanceMeters(from location: CLLocation?) -> Double? {
        guard let location else { return nil }
        return location.distance(from: CLLocation(latitude: latitude, longitude: longitude))
    }

    func formattedDistance(from location: CLLocation?) -> String? {
        guard let meters = distanceMeters(from: location) else { return nil }
        if meters < 1000 {
            return "\(Int(meters.rounded())) m"
        }
        let km = meters / 1000.0
        return String(format: "%.1f km", km).replacingOccurrences(of: ".", with: ",")
    }

    var appleMapsURL: URL? {
        var components = URLComponents(string: "https://maps.apple.com/")
        components?.queryItems = [
            URLQueryItem(name: "q", value: name),
            URLQueryItem(name: "ll", value: "\(latitude),\(longitude)"),
        ]
        return components?.url
    }

    func matches(sport: Sport?, access: VenueAccess?, query: String) -> Bool {
        if let sport, !sports.contains(sport) { return false }
        if let access, self.access != access { return false }
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty { return true }
        let haystack = "\(name) \(district) \(address) \(description) \(tags.joined(separator: " "))"
        return trimmed.split(whereSeparator: \.isWhitespace).allSatisfy {
            haystack.localizedCaseInsensitiveContains($0)
        }
    }
}

enum SportVenueCatalog {
    static let berlin: [SportVenue] = [
        SportVenue(id: "treptower-teufel", name: "Treptower Teufel TC", sports: [.tennis], district: "Baumschulenweg", address: "Köpenicker Landstraße 186, 12437 Berlin", access: .club, description: "Tennisverein mit Außen- und Hallenplätzen. Gastbuchungen nach Saison und Platz.", bookingURL: URL(string: "https://www.treptower-teufel.de/buchung/"), bookingLabel: "Platzbuchung", latitude: 52.471388, longitude: 13.485476),
        SportVenue(id: "btc-gropiusstadt", name: "BTC Gropiusstadt", sports: [.tennis], district: "Rudow", address: "Matthäusweg 8, 12355 Berlin", access: .club, description: "Sechs Sandplätze im Freien und zwei Teppichplätze in der Halle. Buchung auch für Gäste.", bookingURL: URL(string: "https://btc-gropiusstadt.ebusy.de/"), bookingLabel: "Platzbuchung", latitude: 52.419405, longitude: 13.470354),
        SportVenue(id: "itc-berlin", name: "Internationaler Tennis-Club Berlin", sports: [.tennis], district: "Tegel", address: "Kurt-Schumacher-Damm 160a, 13405 Berlin", access: .club, description: "Gastbuchungen für den Außen-Sandplatz 5.", bookingURL: URL(string: "https://itc-berlin.com/platzbuchung/"), bookingLabel: "Platzbuchung", latitude: 52.556572, longitude: 13.305389),
        SportVenue(id: "spok-tennis", name: "spok Tennis", sports: [.tennis], district: "Niederschönhausen", address: "Nordendstraße 56, 13156 Berlin", access: .bookable, description: "Sieben Sandplätze und zwei Hallenplätze. Buchung auch ohne Mitgliedschaft.", bookingURL: URL(string: "https://www.eversports.de/widget/w/twi5ad"), bookingLabel: "Platzbuchung", latitude: 52.588974, longitude: 13.390741),
        SportVenue(id: "sv-reinickendorf-tennis", name: "SV Reinickendorf 1896 Tennis", sports: [.tennis], district: "Tegel", address: "Finnentroper Weg 38a, 13507 Berlin", access: .club, description: "Sechs Sandplätze. Zwei Plätze haben saisonal eine Traglufthalle.", bookingURL: URL(string: "https://tennis-svr.ebusy.de/"), bookingLabel: "Platzbuchung", latitude: 52.571483, longitude: 13.28456),
        SportVenue(id: "lttc-rot-weiss", name: "LTTC „Rot-Weiß“ e. V.", sports: [.tennis], district: "Grunewald", address: "Gottfried-von-Cramm-Weg 47–55, 14193 Berlin", access: .club, description: "Traditionsreicher Tennisclub im Grunewald mit Turnier- und Vereinsplätzen im Freien und in der Halle.", bookingURL: nil, bookingLabel: nil, latitude: 52.4836, longitude: 13.2755),
        SportVenue(id: "tc-blau-weiss", name: "TC 1899 Blau-Weiss Berlin e. V.", sports: [.tennis], district: "Grunewald", address: "Waldmeisterstraße 10–20, 14193 Berlin", access: .club, description: "Große Tennisanlage im Grunewald mit Sandplätzen, Traglufthalle und Vereinsbetrieb.", bookingURL: nil, bookingLabel: nil, latitude: 52.4862, longitude: 13.2801),
        SportVenue(id: "tc-scc-berlin", name: "TC SCC Berlin e. V.", sports: [.tennis], district: "Westend", address: "Waldschulallee 45, 14055 Berlin", access: .club, description: "Tennisverein im Westend am Eichkamp mit Außenplätzen und ganzjähriger Hallennutzung.", bookingURL: nil, bookingLabel: nil, latitude: 52.5085, longitude: 13.253),
        SportVenue(id: "bttc-gruen-weiss", name: "BTTC Grün-Weiß e. V.", sports: [.tennis], district: "Lichterfelde / Lankwitz", address: "Scheelestraße 45c, 12209 Berlin", access: .club, description: "Berliner Tennis- und Tischtennisclub mit Sandplätzen und saisonaler Traglufthalle.", bookingURL: nil, bookingLabel: nil, latitude: 52.4286, longitude: 13.3323),
        SportVenue(id: "tc-tiergarten", name: "Tennis-Club Tiergarten e. V.", sports: [.tennis], district: "Tiergarten", address: "Kruppstraße 15b, 10557 Berlin", access: .club, description: "Zentral gelegene Vereinsanlage mit Sandplätzen nahe Hauptbahnhof und Tiergarten.", bookingURL: nil, bookingLabel: nil, latitude: 52.5273, longitude: 13.3444),
        SportVenue(id: "preussenpark-tennis", name: "Preußenpark Berlin", sports: [.tennis], district: "Lankwitz", address: "Kamenzer Damm 34, 12249 Berlin", access: .bookable, description: "Hallen- und Außenplätze für Tennis am Sportpark Preußen, stundenweise ohne Mitgliedschaft buchbar.", bookingURL: URL(string: "https://www.preussenpark-berlin.de/"), bookingLabel: "Platzbuchung", latitude: 52.4332, longitude: 13.3524),
        SportVenue(id: "volkspark-wilmersdorf-tennis", name: "Öffentlicher Tennisplatz Volkspark Wilmersdorf", sports: [.tennis], district: "Wilmersdorf", address: "Prinzregentenstraße / Bundesallee, 10715 Berlin", access: .free, description: "Kostenfrei nutzbarer öffentlicher Kunstrasen-Tennisplatz im Volkspark Wilmersdorf ohne Voranmeldung.", bookingURL: nil, bookingLabel: nil, latitude: 52.4836, longitude: 13.3242),
        SportVenue(id: "harbigstrasse-tennis", name: "Öffentliche Tennisplätze Harbigstraße", sports: [.tennis], district: "Westend", address: "Harbigstraße 34, 14055 Berlin", access: .free, description: "Zwei unentgeltliche Kunststoff-Außenplätze im Sportpark Charlottenburg; Reservierung saisonal über das Sportamt.", bookingURL: nil, bookingLabel: nil, latitude: 52.5105, longitude: 13.2518),
        SportVenue(id: "bjj-dojo", name: "BJJ Dojo Berlin", sports: [.bjj], district: "Kreuzberg", address: "Bergmannstraße 5, 10961 Berlin", access: .club, description: "Gi- und No-Gi-Kurse sowie Open Mat. Der Eingang liegt im 2. Stock von Gebäude 5.", bookingURL: URL(string: "https://bjj.berlin/probetraining/"), bookingLabel: "Probetraining", latitude: 52.489667, longitude: 13.388763),
        SportVenue(id: "fenriz", name: "Fenriz Gym / Gracie Academy", sports: [.bjj], district: "Kreuzberg", address: "Lobeckstraße 36, 10969 Berlin", access: .club, description: "BJJ-Kurse, Probetraining und Open Mat mit vorheriger Reservierung.", bookingURL: URL(string: "https://www.fenriz-gym.com/kursplan"), bookingLabel: "Kursplan", latitude: 52.503723, longitude: 13.407642),
        SportVenue(id: "bjj-akademie", name: "BJJ Akademie Berlin", sports: [.bjj], district: "Schöneberg", address: "Hauptstraße 103, 10827 Berlin", access: .club, description: "Open Mat im Gi. Externe Gäste brauchen ein laufendes BJJ-Training und mindestens einen lilafarbenen Gürtel.", bookingURL: URL(string: "https://bjjberlin.de/page/open-mat"), bookingLabel: "Open Mat", latitude: 52.47988, longitude: 13.346229),
        SportVenue(id: "hilti-bjj", name: "Hilti BJJ Berlin / IMAG e. V.", sports: [.bjj], district: "Wedding", address: "Oudenarder Straße 16, 13347 Berlin", access: .club, description: "Vereinstraining bei IMAG e. V. und Hilti BJJ für Einsteiger und Wettkämpfer im Gi und No-Gi.", bookingURL: URL(string: "https://www.hiltibjj.de/stundenplan.html"), bookingLabel: "Kursplan", latitude: 52.553337, longitude: 13.360579),
        SportVenue(id: "fightzone", name: "Fightzone Berlin / Checkmat", sports: [.bjj], district: "Rummelsburg", address: "Marktstraße 6, 10317 Berlin", access: .club, description: "Gi und No-Gi im Victoria-Center nahe Ostkreuz. Probetraining auf Anfrage.", bookingURL: nil, bookingLabel: nil, latitude: 52.503462, longitude: 13.473074),
        SportVenue(id: "spitfire", name: "Spitfire Gym Berlin", sports: [.bjj], district: "Wedding", address: "Müllerstraße 46, 13349 Berlin", access: .club, description: "Gi- und No-Gi-Kurse. Zugang über die Ungarnstraße.", bookingURL: URL(string: "https://spitfire.berlin/probetraining/"), bookingLabel: "Probetraining", latitude: 52.551776, longitude: 13.350104),
        SportVenue(id: "ringside-gym", name: "Ringside Gym Berlin", sports: [.bjj], district: "Lichtenberg", address: "Herzbergstraße 87–99, 10365 Berlin", access: .club, description: "Kampfsport- und Grappling-Gym mit BJJ- und No-Gi-Einheiten; Eingang über die Siegfriedstraße 65.", bookingURL: URL(string: "https://ringsidegym.de/"), bookingLabel: "Probetraining", latitude: 52.527036, longitude: 13.500338),
        SportVenue(id: "gracie-jiu-jitsu-team", name: "Gracie Jiu-Jitsu Team Berlin", sports: [.bjj], district: "Lichtenberg", address: "Paul-Junius-Straße 69, 10369 Berlin", access: .club, description: "Traditionelles Gracie-Jiu-Jitsu und Grappling-Training für Einsteiger und Fortgeschrittene.", bookingURL: URL(string: "https://gjj-team-berlin.de/"), bookingLabel: "Probetraining", latitude: 52.52554, longitude: 13.48622),
        SportVenue(id: "tempelhofer-feld", name: "Tempelhofer Feld", sports: [.fussball, .laufen], district: "Tempelhof", address: "Tempelhofer Damm 45, 12101 Berlin", access: .free, description: "Weitläufiges Gelände mit Bolz- und Kleinfeldbereichen sowie der bekannten 5-km-Laufstrecke auf der Landebahn.", bookingURL: nil, bookingLabel: nil, latitude: 52.476, longitude: 13.395),
        SportVenue(id: "goerlitzer-park-bolzplatz", name: "Görlitzer Park Bolzplatz", sports: [.fussball], district: "Kreuzberg", address: "Görlitzer Straße 1, 10997 Berlin", access: .free, description: "Öffentlicher Bolzplatz und Kunstrasen-Kleinfeld im Görlitzer Park für spontane Kicks.", bookingURL: nil, bookingLabel: nil, latitude: 52.4968, longitude: 13.4378),
        SportVenue(id: "mauerpark-bolzplatz", name: "Mauerpark Bolzplatz", sports: [.fussball], district: "Prenzlauer Berg", address: "Gleimstraße 55, 10437 Berlin", access: .free, description: "Öffentliches Kleinfeld im Mauerpark nahe Gleimstraße, frei zugänglich für Freizeitrunden.", bookingURL: nil, bookingLabel: nil, latitude: 52.5424, longitude: 13.4033),
        SportVenue(id: "volkspark-friedrichshain-sport", name: "Volkspark Friedrichshain Sport- & Bolzplätze", sports: [.fussball, .laufen], district: "Friedrichshain", address: "Am Friedrichshain 1, 10249 Berlin", access: .free, description: "Öffentliche Kleinfeld- und Bolzplätze sowie abwechslungsreiche Parkwege für Laufrunden und Intervalle.", bookingURL: nil, bookingLabel: nil, latitude: 52.528, longitude: 13.4363),
        SportVenue(id: "sportpark-preussen", name: "Sportpark Preußen / BFC Preussen", sports: [.fussball], district: "Lankwitz", address: "Malteserstraße 24, 12249 Berlin", access: .club, description: "Große Vereins-Sportanlage mit Rasen- und Kunstrasenplätzen am Preußenstadion.", bookingURL: nil, bookingLabel: nil, latitude: 52.43267, longitude: 13.35405),
        SportVenue(id: "soccerworld-berlin", name: "Soccerworld Berlin", sports: [.fussball], district: "Marienfelde", address: "Richard-Tauber-Damm 36, 12277 Berlin", access: .bookable, description: "Indoor-Soccerhalle mit Kunstrasen-Kleinfeldern und stundenweiser Platzbuchung für Teams.", bookingURL: URL(string: "https://www.soccerworld-berlin.de/"), bookingLabel: "Platzbuchung", latitude: 52.42875, longitude: 13.3821),
        SportVenue(id: "fc-internationale", name: "FC Internationale Berlin (INTER-Arena)", sports: [.fussball], district: "Schöneberg", address: "Vorarlberger Damm 38, 12157 Berlin", access: .club, description: "Vereinsgelände des FC Internationale Berlin am Südkreuz mit Kunstrasen- und Großfeldplätzen.", bookingURL: nil, bookingLabel: nil, latitude: 52.4789, longitude: 13.3524),
        SportVenue(id: "hertha-olympiapark", name: "Olympiapark / Hertha BSC Trainingsgelände", sports: [.fussball], district: "Westend", address: "Hanns-Braun-Straße 2, 14053 Berlin", access: .club, description: "Vereins- und Jugendtrainingsgelände im Olympiapark Berlin rund um das Hanns-Braun-Gelände.", bookingURL: nil, bookingLabel: nil, latitude: 52.51999, longitude: 13.24462),
        SportVenue(id: "union-wuhlheide", name: "1. FC Union Berlin / Trainingsgelände An der Wuhlheide", sports: [.fussball], district: "Köpenick", address: "An der Wuhlheide 263, 12555 Berlin", access: .club, description: "Vereins- und Nachwuchsplätze am Stadion An der Alten Försterei in der Wuhlheide.", bookingURL: nil, bookingLabel: nil, latitude: 52.457, longitude: 13.56814),
        SportVenue(id: "grosser-tiergarten", name: "Großer Tiergarten", sports: [.laufen], district: "Tiergarten", address: "Straße des 17. Juni, 10785 Berlin", access: .free, description: "Schattige Park- und Kieswege im Zentrum Berlins für lockere Dauerläufe und längere Runden.", bookingURL: nil, bookingLabel: nil, latitude: 52.5145, longitude: 13.3501),
        SportVenue(id: "jahn-sportpark-laufbahn", name: "Friedrich-Ludwig-Jahn-Sportpark (Laufbahn)", sports: [.laufen, .fussball], district: "Prenzlauer Berg", address: "Cantianstraße 24, 10437 Berlin", access: .free, description: "400-m-Tartanbahn im Kleinen Stadion für freies Tempotraining außerhalb geschlossener Vereinszeiten sowie Vereinsplätze.", bookingURL: nil, bookingLabel: nil, latitude: 52.543056, longitude: 13.405278),
        SportVenue(id: "mommsenstadion", name: "Mommsenstadion / Laufbahn Eichkamp", sports: [.laufen], district: "Westend", address: "Waldschulallee 34, 14055 Berlin", access: .club, description: "Leichtathletik- und Stadionanlage am Eichkamp für Bahn- und Vereinstraining.", bookingURL: nil, bookingLabel: nil, latitude: 52.500833, longitude: 13.264167),
        SportVenue(id: "schlachtensee", name: "Schlachtensee / Grunewald", sports: [.laufen], district: "Zehlendorf", address: "Am Schlachtensee, 14129 Berlin", access: .free, description: "Rund 5,5 km langer Ufer- und Waldweg rund um den Schlachtensee mit Anschluss in den Grunewald.", bookingURL: nil, bookingLabel: nil, latitude: 52.442778, longitude: 13.216667),
        SportVenue(id: "treptower-park", name: "Treptower Park", sports: [.laufen], district: "Alt-Treptow", address: "Puschkinallee, 12435 Berlin", access: .free, description: "Flache Strecken entlang der Spree und durch den Park Richtung Plänterwald.", bookingURL: nil, bookingLabel: nil, latitude: 52.4883, longitude: 13.4696),
        SportVenue(id: "boxhagener-platz", name: "Boxhagener Platz Basketballfeld", sports: [.basketball], district: "Friedrichshain", address: "Boxhagener Platz, 10245 Berlin", access: .free, description: "Beliebter öffentlicher Streetball-Court mitten auf dem Boxhagener Platz.", bookingURL: nil, bookingLabel: nil, latitude: 52.5109, longitude: 13.4597),
        SportVenue(id: "mauerpark-basketball", name: "Mauerpark Basketballplatz", sports: [.basketball], district: "Prenzlauer Berg", address: "Bernauer Straße 63–64, 10435 Berlin", access: .free, description: "Öffentliche Streetball-Körbe im Mauerpark entlang der Bernauer Straße.", bookingURL: nil, bookingLabel: nil, latitude: 52.5408, longitude: 13.4024),
        SportVenue(id: "monbijoupark-basketball", name: "Monbijoupark Basketballplatz", sports: [.basketball], district: "Mitte", address: "Monbijoustraße 3b, 10117 Berlin", access: .free, description: "Zentraler Freiplatz im Monbijoupark unweit von Oranienburger Straße und Spree.", bookingURL: nil, bookingLabel: nil, latitude: 52.523028, longitude: 13.395222),
        SportVenue(id: "gleisdreieck-basketball", name: "Park am Gleisdreieck (Westpark Courts)", sports: [.basketball], district: "Kreuzberg", address: "Möckernstraße 26, 10963 Berlin", access: .free, description: "Gepflegte öffentliche Basketball- und Streetballfelder im Westpark am Gleisdreieck.", bookingURL: nil, bookingLabel: nil, latitude: 52.4981, longitude: 13.3793),
        SportVenue(id: "volkspark-friedrichshain-basketball", name: "Volkspark Friedrichshain Basketballfelder", sports: [.basketball], district: "Friedrichshain", address: "Am Friedrichshain, 10249 Berlin", access: .free, description: "Mehrere frei zugängliche Basketballkörbe im westlichen Sportbereich des Volksparks.", bookingURL: nil, bookingLabel: nil, latitude: 52.5273, longitude: 13.4348),
        SportVenue(id: "schillerpark-basketball", name: "Schillerpark Freiplätze", sports: [.basketball], district: "Wedding", address: "Barfusstraße 34, 13349 Berlin", access: .free, description: "Öffentliche Basketball- und Streetballanlage am nördlichen Rand des Schillerparks.", bookingURL: nil, bookingLabel: nil, latitude: 52.5569, longitude: 13.3523),
        SportVenue(id: "alba-berlin-jugend", name: "ALBA Berlin Trainings- & Jugendstandort", sports: [.basketball], district: "Prenzlauer Berg", address: "Cantianstraße 24, 10437 Berlin", access: .club, description: "Vereins- und Jugendstandort von ALBA Berlin am Friedrich-Ludwig-Jahn-Sportpark.", bookingURL: URL(string: "https://www.albaberlin.de/jugend/"), bookingLabel: "Vereinsinfos", latitude: 52.5435, longitude: 13.4041),
    ]

    static func venues(for sport: Sport?, access: VenueAccess? = nil, query: String = "") -> [SportVenue] {
        berlin.filter { $0.matches(sport: sport, access: access, query: query) }
    }
}
