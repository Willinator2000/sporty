import SwiftUI

struct DiscoverPlacesView: View {
    @Binding var selectedSport: Sport?
    let onPlanRound: (SportVenue, Sport) -> Void

    @State private var accessFilter: VenueAccess?
    @State private var query = ""

    private var filteredVenues: [SportVenue] {
        SportVenueCatalog.venues(for: selectedSport, access: accessFilter, query: query)
    }

    var body: some View {
        List {
            Section {
                sportFilterBar
                accessFilterBar
            }
            .listRowInsets(EdgeInsets(top: 6, leading: 16, bottom: 6, trailing: 16))
            .listRowBackground(Color.clear)
            .listRowSeparator(.hidden)

            Section {
                if filteredVenues.isEmpty {
                    ContentUnavailableView(
                        "Keine Sportstätten gefunden",
                        systemImage: "mappin.slash",
                        description: Text("Passe Sportart, Zugang oder Suchbegriff an.")
                    )
                } else {
                    ForEach(filteredVenues) { venue in
                        VenueCardRow(
                            venue: venue,
                            preferredSport: selectedSport,
                            onPlanRound: onPlanRound
                        )
                    }
                }
            } header: {
                Text(filteredVenues.count == 1
                     ? "1 geprüfter Ort · Berlin"
                     : "\(filteredVenues.count) geprüfte Orte · Berlin")
            }
        }
        .listStyle(.insetGrouped)
        .navigationTitle("Entdecken")
        .searchable(text: $query, prompt: "Name, Bezirk oder Adresse")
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

    private var accessFilterBar: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                accessChip(title: "Alle Zugänge", value: nil)
                ForEach(VenueAccess.allCases) { access in
                    accessChip(title: access.title, value: access)
                }
            }
            .padding(.vertical, 2)
        }
    }

    private func accessChip(title: String, value: VenueAccess?) -> some View {
        let isSelected = accessFilter == value
        return Button {
            accessFilter = value
        } label: {
            Text(title)
                .font(.caption.weight(.semibold))
                .padding(.horizontal, 12)
                .padding(.vertical, 7)
                .foregroundStyle(isSelected ? .white : .secondary)
                .background(
                    isSelected
                        ? AnyShapeStyle(selectedSport?.tintColor ?? SportyBrand.accent)
                        : AnyShapeStyle(Color.secondary.opacity(0.14)),
                    in: .capsule
                )
        }
        .buttonStyle(.plain)
    }
}

private struct VenueCardRow: View {
    let venue: SportVenue
    let preferredSport: Sport?
    let onPlanRound: (SportVenue, Sport) -> Void

    private var primarySport: Sport {
        if let preferredSport, venue.sports.contains(preferredSport) { return preferredSport }
        return venue.sports.first ?? .tennis
    }

    private var badgeColor: Color {
        switch venue.access {
        case .free: .green
        case .club: .blue
        case .bookable: .orange
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .center, spacing: 8) {
                Label(venue.access.title, systemImage: venue.access == .free ? "leaf.fill" : venue.access == .club ? "person.3.fill" : "calendar")
                    .font(.caption2.weight(.bold))
                    .foregroundStyle(badgeColor)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                    .background(badgeColor.opacity(0.14), in: .capsule)

                Text(venue.district)
                    .font(.caption)
                    .foregroundStyle(.secondary)

                Spacer()

                Image(systemName: primarySport.symbolName)
                    .font(.subheadline)
                    .foregroundStyle(primarySport.tintColor)
            }

            Text(venue.name)
                .font(.headline)

            Text(venue.address)
                .font(.subheadline)
                .foregroundStyle(.secondary)

            if !venue.description.isEmpty {
                Text(venue.description)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .lineLimit(2)
            }

            HStack(spacing: 10) {
                Button {
                    onPlanRound(venue, primarySport)
                } label: {
                    Label("Runde planen", systemImage: "calendar.badge.plus")
                        .font(.subheadline.weight(.semibold))
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.small)

                if let mapsURL = venue.appleMapsURL {
                    Link(destination: mapsURL) {
                        Label("Route", systemImage: "map")
                            .font(.subheadline.weight(.medium))
                    }
                    .buttonStyle(.bordered)
                    .controlSize(.small)
                }

                if let bookingURL = venue.bookingURL {
                    Link(destination: bookingURL) {
                        Label(venue.bookingLabel ?? "Buchung", systemImage: "arrow.up.right.square")
                            .font(.subheadline.weight(.medium))
                    }
                    .buttonStyle(.bordered)
                    .controlSize(.small)
                }
            }
            .padding(.top, 2)
        }
        .padding(.vertical, 6)
    }
}
