import SwiftUI
import UIKit

// MARK: - Spacing & Radius Scale (matches Figma "Sporty iOS / Scale")

enum SportySpacing {
    static let xs: CGFloat = 4
    static let sm: CGFloat = 8
    static let md: CGFloat = 12
    static let lg: CGFloat = 16
    static let xl: CGFloat = 24
}

enum SportyRadius {
    static let sm: CGFloat = 10
    static let md: CGFloat = 14
    static let lg: CGFloat = 18
    static let xl: CGFloat = 24
    static let pill: CGFloat = 999
}

// MARK: - Brand & Semantic Theme

enum SportyBrand {
    static let accent = Color(red: 0.875, green: 0.392, blue: 0.247) // #DF643F
    static let accentBright = Color(red: 0.933, green: 0.455, blue: 0.298) // #EE744C
    static let ivory = Color(red: 0.969, green: 0.953, blue: 0.914) // #F7F3E9
}

enum SportyTheme {
    static var background: Color { Color(uiColor: .systemBackground) }
    static var groupedBackground: Color { Color(uiColor: .systemGroupedBackground) }
    static var surface: Color { Color(uiColor: .secondarySystemGroupedBackground) }
    static var surfaceElevated: Color { Color(uiColor: .tertiarySystemGroupedBackground) }
    static var hairline: Color { Color(uiColor: .separator).opacity(0.45) }

    static let confirmed = Color(red: 0.16, green: 0.72, blue: 0.42)
    static let pending = Color(red: 0.91, green: 0.62, blue: 0.16)
    static let danger = Color(red: 0.90, green: 0.29, blue: 0.26)
}

// MARK: - Team Themes (Football & Basketball — matches src/teamThemes.ts)

struct TeamTheme: Identifiable, Hashable, Codable, Sendable {
    let id: String
    let name: String
    let shortName: String
    let sport: Sport
    let accentHex: String
    let bannerHex: String

    var accentColor: Color { Color(sportyHex: accentHex) }
    var bannerColor: Color { Color(sportyHex: bannerHex) }

    static let all: [TeamTheme] = [
        // Fußball
        TeamTheme(id: "hertha", name: "Hertha BSC", shortName: "Hertha", sport: .fussball, accentHex: "#2F78E6", bannerHex: "#12294F"),
        TeamTheme(id: "union", name: "1. FC Union Berlin", shortName: "Union", sport: .fussball, accentHex: "#D93636", bannerHex: "#4A1414"),
        TeamTheme(id: "bvb", name: "Borussia Dortmund", shortName: "BVB", sport: .fussball, accentHex: "#E0B416", bannerHex: "#30280A"),
        TeamTheme(id: "bayern", name: "FC Bayern München", shortName: "Bayern", sport: .fussball, accentHex: "#D12647", bannerHex: "#47121E"),
        TeamTheme(id: "frankfurt", name: "Eintracht Frankfurt", shortName: "SGE", sport: .fussball, accentHex: "#D63838", bannerHex: "#2C1414"),
        TeamTheme(id: "hsv", name: "Hamburger SV", shortName: "HSV", sport: .fussball, accentHex: "#2A7BE0", bannerHex: "#102C4A"),
        TeamTheme(id: "real", name: "Real Madrid", shortName: "Real", sport: .fussball, accentHex: "#C9A542", bannerHex: "#2A2314"),
        TeamTheme(id: "barca", name: "FC Barcelona", shortName: "Barça", sport: .fussball, accentHex: "#3868C8", bannerHex: "#241838"),
        // Basketball
        TeamTheme(id: "alba", name: "ALBA Berlin", shortName: "ALBA", sport: .basketball, accentHex: "#E5B81E", bannerHex: "#2F260B"),
        TeamTheme(id: "lakers", name: "LA Lakers", shortName: "Lakers", sport: .basketball, accentHex: "#9B5CE6", bannerHex: "#2C1842"),
        TeamTheme(id: "bulls", name: "Chicago Bulls", shortName: "Bulls", sport: .basketball, accentHex: "#D9323D", bannerHex: "#421418"),
        TeamTheme(id: "celtics", name: "Boston Celtics", shortName: "Celtics", sport: .basketball, accentHex: "#26A35E", bannerHex: "#113420"),
    ]

    static func teams(for sport: Sport?) -> [TeamTheme] {
        guard let sport else { return [] }
        return all.filter { $0.sport == sport }
    }

    static func find(id: String?) -> TeamTheme? {
        guard let id else { return nil }
        return all.first { $0.id == id }
    }
}

// MARK: - Sport World Identity (scalable per-sport identity)

struct SportWorldProfile: Sendable {
    let tagline: String
    let highlightChips: [String]
    let roundVerb: String
    let levelHint: String
    let secondaryAccent: Color
    let motifSymbol: String
}

extension Sport {
    var tintColor: Color {
        switch self {
        case .tennis: Color(sportyHex: "#2E8B57")       // Court green with high legibility
        case .bjj: Color(sportyHex: "#4C6BF0")          // Mat indigo
        case .fussball: Color(sportyHex: "#009B72")     // Pitch emerald
        case .laufen: Color(sportyHex: "#14AAB0")       // Track cyan-teal
        case .basketball: Color(sportyHex: "#DE7A22")   // Hardwood amber-orange
        }
    }

    func resolvedTint(selectedTeamId: String?) -> Color {
        if let team = TeamTheme.find(id: selectedTeamId), team.sport == self {
            return team.accentColor
        }
        return tintColor
    }

    var worldProfile: SportWorldProfile {
        switch self {
        case .tennis:
            SportWorldProfile(
                tagline: "Sand & Hartplatz · Einzel, Doppel & LK",
                highlightChips: ["Einzel", "Doppel", "Sandplatz", "ATP/WTA"],
                roundVerb: "Match planen",
                levelHint: "LK 1–25 oder Freizeit",
                secondaryAccent: Color(sportyHex: "#C56843"),
                motifSymbol: "tennisball.fill"
            )
        case .bjj:
            SportWorldProfile(
                tagline: "Matten, Gi & No-Gi · Open Mats & Akademien",
                highlightChips: ["Gi", "No-Gi", "Open Mat", "IBJJF"],
                roundVerb: "Open Mat planen",
                levelHint: "Weiß- bis Schwarzgurt",
                secondaryAccent: Color(sportyHex: "#253482"),
                motifSymbol: "figure.martial.arts"
            )
        case .fussball:
            SportWorldProfile(
                tagline: "Kleinfeld, Vereine & Teamfarben",
                highlightChips: ["5v5", "7v7", "Bolzplatz", "Bundesliga"],
                roundVerb: "Kick planen",
                levelHint: "Freizeit bis Verbandsliga",
                secondaryAccent: Color(sportyHex: "#115C44"),
                motifSymbol: "soccerball"
            )
        case .basketball:
            SportWorldProfile(
                tagline: "3x3 & 5v5 · Courts, Hallen & Teams",
                highlightChips: ["3x3", "5v5", "Freiplatz", "BBL / NBA"],
                roundVerb: "Pickup planen",
                levelHint: "Streetball bis Verein",
                secondaryAccent: Color(sportyHex: "#8C4212"),
                motifSymbol: "basketball.fill"
            )
        case .laufen:
            SportWorldProfile(
                tagline: "Pace, Distanzen, Laufgruppen & Bestzeiten",
                highlightChips: ["5K", "10K", "Tempo", "Lauftreff"],
                roundVerb: "Lauftreff planen",
                levelHint: "Pace z. B. 5:30 min/km",
                secondaryAccent: Color(sportyHex: "#0B6670"),
                motifSymbol: "figure.run"
            )
        }
    }
}

extension Color {
    init(sportyHex hex: String) {
        let cleaned = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        var value: UInt64 = 0
        Scanner(string: cleaned).scanHexInt64(&value)
        let r = Double((value >> 16) & 0xFF) / 255.0
        let g = Double((value >> 8) & 0xFF) / 255.0
        let b = Double(value & 0xFF) / 255.0
        self.init(red: r, green: g, blue: b)
    }
}

// MARK: - Precision Kinetic Sporty Brand Mark (180-deg symmetric vector S)

struct SportyBrandMarkView: View {
    var size: CGFloat = 28
    var accent: Color = SportyBrand.accent
    var showShell: Bool = true

    var body: some View {
        ZStack {
            if showShell {
                RoundedRectangle(cornerRadius: size * 0.26, style: .continuous)
                    .fill(
                        LinearGradient(
                            colors: [Color(sportyHex: "#191C22"), Color(sportyHex: "#0C0D11")],
                            startPoint: .topLeading,
                            endPoint: .bottomTrailing
                        )
                    )
            }
            Canvas { ctx, sz in
                let scale = min(sz.width, sz.height) / 1000.0
                let transform = CGAffineTransform(scaleX: scale, y: scale)

                var upper = Path()
                upper.move(to: CGPoint(x: 754, y: 314))
                upper.addLine(to: CGPoint(x: 648, y: 374))
                upper.addCurve(to: CGPoint(x: 516, y: 298), control1: CGPoint(x: 626, y: 320), control2: CGPoint(x: 584, y: 298))
                upper.addLine(to: CGPoint(x: 448, y: 298))
                upper.addCurve(to: CGPoint(x: 336, y: 378), control1: CGPoint(x: 374, y: 298), control2: CGPoint(x: 336, y: 332))
                upper.addCurve(to: CGPoint(x: 434, y: 444), control1: CGPoint(x: 336, y: 420), control2: CGPoint(x: 370, y: 444))
                upper.addLine(to: CGPoint(x: 516, y: 444))
                upper.addLine(to: CGPoint(x: 446, y: 556))
                upper.addLine(to: CGPoint(x: 422, y: 556))
                upper.addCurve(to: CGPoint(x: 218, y: 380), control1: CGPoint(x: 292, y: 556), control2: CGPoint(x: 218, y: 490))
                upper.addCurve(to: CGPoint(x: 448, y: 190), control1: CGPoint(x: 218, y: 264), control2: CGPoint(x: 308, y: 190))
                upper.addLine(to: CGPoint(x: 524, y: 190))
                upper.addCurve(to: CGPoint(x: 754, y: 314), control1: CGPoint(x: 644, y: 190), control2: CGPoint(x: 726, y: 234))
                upper.closeSubpath()

                var lower = Path()
                lower.move(to: CGPoint(x: 246, y: 686))
                lower.addLine(to: CGPoint(x: 352, y: 626))
                lower.addCurve(to: CGPoint(x: 484, y: 702), control1: CGPoint(x: 374, y: 680), control2: CGPoint(x: 416, y: 702))
                lower.addLine(to: CGPoint(x: 552, y: 702))
                lower.addCurve(to: CGPoint(x: 664, y: 622), control1: CGPoint(x: 626, y: 702), control2: CGPoint(x: 664, y: 668))
                lower.addCurve(to: CGPoint(x: 566, y: 556), control1: CGPoint(x: 664, y: 580), control2: CGPoint(x: 630, y: 556))
                lower.addLine(to: CGPoint(x: 484, y: 556))
                lower.addLine(to: CGPoint(x: 554, y: 444))
                lower.addLine(to: CGPoint(x: 578, y: 444))
                lower.addCurve(to: CGPoint(x: 782, y: 620), control1: CGPoint(x: 708, y: 444), control2: CGPoint(x: 782, y: 510))
                lower.addCurve(to: CGPoint(x: 552, y: 810), control1: CGPoint(x: 782, y: 736), control2: CGPoint(x: 692, y: 810))
                lower.addLine(to: CGPoint(x: 476, y: 810))
                lower.addCurve(to: CGPoint(x: 246, y: 686), control1: CGPoint(x: 356, y: 810), control2: CGPoint(x: 274, y: 766))
                lower.closeSubpath()

                ctx.fill(upper.applying(transform), with: .color(accent))
                ctx.fill(lower.applying(transform), with: .color(SportyBrand.ivory))
            }
            .padding(showShell ? size * 0.14 : 0)
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

struct SportyWordmarkView: View {
    var accent: Color = SportyBrand.accent
    var subtitle: String? = nil

    var body: some View {
        HStack(spacing: 8) {
            SportyBrandMarkView(size: 28, accent: accent)
            HStack(spacing: 0) {
                Text("sporty")
                    .font(.system(size: 21, weight: .bold, design: .default))
                    .tracking(-0.5)
                    .foregroundStyle(.primary)
                Text(".")
                    .font(.system(size: 21, weight: .bold, design: .default))
                    .foregroundStyle(accent)
            }
            if let subtitle {
                Text(subtitle)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(accent)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                    .background(accent.opacity(0.14), in: .capsule)
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel(subtitle.map { "Sporty \($0)" } ?? "Sporty")
    }
}

// MARK: - Native Apple Liquid Glass Modifiers (with Reduce Transparency & iOS 18 Fallback)

struct SportyGlassPillModifier: ViewModifier {
    let selected: Bool
    let tint: Color
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency

    func body(content: Content) -> some View {
        if selected {
            content
                .foregroundStyle(.white)
                .background(tint, in: .capsule)
        } else if reduceTransparency {
            content
                .foregroundStyle(.primary)
                .background(SportyTheme.surface, in: .capsule)
                .overlay(Capsule().strokeBorder(SportyTheme.hairline, lineWidth: 1))
        } else {
            if #available(iOS 26.0, *) {
                content
                    .foregroundStyle(.primary)
                    .glassEffect(.regular.interactive(), in: .capsule)
            } else {
                content
                    .foregroundStyle(.primary)
                    .background(.regularMaterial, in: .capsule)
                    .overlay(Capsule().strokeBorder(SportyTheme.hairline, lineWidth: 0.75))
            }
        }
    }
}

struct SportyGlassCircleModifier: ViewModifier {
    var tint: Color? = nil
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency

    func body(content: Content) -> some View {
        if reduceTransparency {
            content
                .background(SportyTheme.surface, in: .circle)
                .overlay(Circle().strokeBorder(SportyTheme.hairline, lineWidth: 1))
        } else {
            if #available(iOS 26.0, *) {
                if let tint {
                    content
                        .glassEffect(.regular.tint(tint.opacity(0.24)).interactive(), in: .circle)
                } else {
                    content
                        .glassEffect(.regular.interactive(), in: .circle)
                }
            } else {
                content
                    .background(.ultraThinMaterial, in: .circle)
                    .overlay(Circle().strokeBorder(SportyTheme.hairline, lineWidth: 0.75))
            }
        }
    }
}

extension View {
    func sportyGlassPill(selected: Bool, tint: Color = SportyBrand.accent) -> some View {
        modifier(SportyGlassPillModifier(selected: selected, tint: tint))
    }

    func sportyGlassCircle(tint: Color? = nil) -> some View {
        modifier(SportyGlassCircleModifier(tint: tint))
    }
}

// MARK: - Accessible High-Contrast Buttons (Fixes UX-09, UX-11, UX-12)

struct SportyPrimaryButton: View {
    let title: String
    var systemImage: String? = nil
    var tint: Color = SportyBrand.accent
    var busy: Bool = false
    var disabled: Bool = false
    let action: () -> Void

    private var isInactive: Bool { busy || disabled }

    var body: some View {
        Button {
            SportyHaptics.impact(.light)
            action()
        } label: {
            HStack(spacing: 8) {
                if busy {
                    ProgressView()
                        .tint(.white)
                        .controlSize(.small)
                } else if let systemImage {
                    Image(systemName: systemImage)
                        .font(.subheadline.weight(.semibold))
                }
                Text(title)
                    .font(.subheadline.weight(.semibold))
                    .lineLimit(1)
                    .minimumScaleFactor(0.85)
            }
            .frame(maxWidth: .infinity)
            .frame(minHeight: 46)
            .padding(.horizontal, 16)
            .foregroundStyle(isInactive ? Color.secondary : Color.white)
            .background(
                isInactive ? SportyTheme.surfaceElevated : tint,
                in: Capsule()
            )
            .overlay(
                Capsule()
                    .strokeBorder(isInactive ? SportyTheme.hairline : Color.clear, lineWidth: 1)
            )
        }
        .buttonStyle(.plain)
        .disabled(isInactive)
    }
}

struct SportySecondaryButton: View {
    let title: String
    var systemImage: String? = nil
    var tint: Color = .primary
    let action: () -> Void

    var body: some View {
        Button {
            SportyHaptics.selection()
            action()
        } label: {
            HStack(spacing: 6) {
                if let systemImage {
                    Image(systemName: systemImage)
                        .font(.subheadline.weight(.medium))
                }
                Text(title)
                    .font(.subheadline.weight(.semibold))
                    .lineLimit(1)
                    .minimumScaleFactor(0.85)
            }
            .frame(maxWidth: .infinity)
            .frame(minHeight: 44)
            .padding(.horizontal, 12)
            .foregroundStyle(tint)
            .background(SportyTheme.surfaceElevated, in: Capsule())
        }
        .buttonStyle(.plain)
    }
}

// MARK: - Avatar & Haptics

struct SportyAvatarView: View {
    let name: String
    var tint: Color = SportyBrand.accent
    var size: CGFloat = 38

    private var initials: String {
        let parts = name.split(whereSeparator: \.isWhitespace)
        let chars = parts.prefix(2).compactMap(\.first)
        return chars.isEmpty ? "S" : String(chars).uppercased()
    }

    var body: some View {
        Circle()
            .fill(
                LinearGradient(
                    colors: [tint.opacity(0.28), tint.opacity(0.14)],
                    startPoint: .topLeading,
                    endPoint: .bottomTrailing
                )
            )
            .frame(width: size, height: size)
            .overlay {
                Text(initials)
                    .font(.system(size: max(11, size * 0.36), weight: .bold))
                    .foregroundStyle(tint)
            }
            .overlay(Circle().strokeBorder(tint.opacity(0.22), lineWidth: 1))
            .accessibilityHidden(true)
    }
}

enum SportyHaptics {
    @MainActor static func impact(_ style: UIImpactFeedbackGenerator.FeedbackStyle = .light) {
        guard !UIAccessibility.isReduceMotionEnabled else { return }
        let gen = UIImpactFeedbackGenerator(style: style)
        gen.impactOccurred()
    }

    @MainActor static func selection() {
        guard !UIAccessibility.isReduceMotionEnabled else { return }
        let gen = UISelectionFeedbackGenerator()
        gen.selectionChanged()
    }

    @MainActor static func notify(_ type: UINotificationFeedbackGenerator.FeedbackType) {
        guard !UIAccessibility.isReduceMotionEnabled else { return }
        let gen = UINotificationFeedbackGenerator()
        gen.notificationOccurred(type)
    }
}

// MARK: - Efficient Cached Image Loader (Prevents List Flicker & Row Width Overflow)

actor SportyImageCacheStore {
    static let shared = SportyImageCacheStore()
    private var memory: [URL: UIImage] = [:]
    private let maxEntries = 64

    func image(for url: URL) -> UIImage? {
        memory[url]
    }

    func store(_ image: UIImage, for url: URL) {
        if memory.count >= maxEntries, let firstKey = memory.keys.first {
            memory.removeValue(forKey: firstKey)
        }
        memory[url] = image
    }
}

struct SportyCachedImage: View {
    let url: URL
    var aspectRatio: CGFloat = 4.0 / 5.0
    var contentMode: ContentMode = .fill

    @State private var loaded: UIImage?
    @State private var failed = false

    var body: some View {
        Color.clear
            .aspectRatio(aspectRatio, contentMode: .fit)
            .overlay {
                if let loaded {
                    Image(uiImage: loaded)
                        .resizable()
                        .aspectRatio(contentMode: contentMode)
                        .transition(.opacity.animation(.easeOut(duration: 0.18)))
                } else if failed {
                    ZStack {
                        SportyTheme.surfaceElevated
                        Image(systemName: "photo")
                            .font(.title2)
                            .foregroundStyle(.secondary)
                    }
                } else {
                    ZStack {
                        SportyTheme.surfaceElevated
                        ProgressView()
                    }
                }
            }
            .clipped()
            .task(id: url) {
                if let cached = await SportyImageCacheStore.shared.image(for: url) {
                    loaded = cached
                    return
                }
                failed = false
                do {
                    var req = URLRequest(url: url)
                    req.cachePolicy = .returnCacheDataElseLoad
                    req.timeoutInterval = 20
                    let (data, response) = try await URLSession.shared.data(for: req)
                    guard !Task.isCancelled,
                          let http = response as? HTTPURLResponse,
                          (200..<300).contains(http.statusCode),
                          let img = UIImage(data: data) else {
                        failed = true
                        return
                    }
                    await SportyImageCacheStore.shared.store(img, for: url)
                    loaded = img
                } catch {
                    if !Task.isCancelled { failed = true }
                }
            }
    }
}
