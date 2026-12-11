import SwiftUI

struct OpenInvitationView: View {
    let onOpen: (String) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var link = ""

    private var id: String? {
        URL(string: link.trimmingCharacters(in: .whitespacesAndNewlines)).flatMap(RoundLink.id(from:))
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Sporty-Link") {
                    TextField("https://sporty-app.de/r/…", text: $link)
                        .autocorrectionDisabled()
#if os(iOS)
                        .textInputAutocapitalization(.never)
                        .keyboardType(.URL)
#endif
                    if !link.isEmpty && id == nil {
                        Text("Füge einen gültigen Sporty-Einladungslink ein.")
                            .foregroundStyle(.secondary)
                    }
                }
            }
            .navigationTitle("Einladung öffnen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button { dismiss() } label: { Image(systemName: "xmark") }
                        .accessibilityLabel("Abbrechen")
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button { if let id { onOpen(id) } } label: { Image(systemName: "checkmark") }
                        .buttonStyle(.borderedProminent)
                        .disabled(id == nil)
                        .accessibilityLabel("Einladung öffnen")
                }
            }
        }
    }
}

struct CreateRoundView: View {
    let api: SportyAPI
    var prefill: CreateRoundPrefill? = nil
    var initialSport: Sport = .tennis
    let onCreate: (String) -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var draft = RoundDraft()
    @State private var selectedBookingURL: URL?
    @State private var selectedBookingLabel: String?
    @State private var showVenuePicker = false
    @State private var showOptionalDetails = false
    @State private var costEuro = 0
    @State private var busy = false
    @State private var error: String?
    @State private var initialized = false

    private var matchingVenuesCount: Int {
        SportVenueCatalog.venues(for: draft.sport).count
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Pflichtangaben") {
                    Picker("Sportart", selection: $draft.sport) {
                        ForEach(Sport.allCases) { item in
                            Label(item.title, systemImage: item.symbolName).tag(item)
                        }
                    }

                    Button {
                        showVenuePicker = true
                    } label: {
                        HStack {
                            Label("Berliner Sportstätte wählen", systemImage: "mappin.and.ellipse")
                            Spacer()
                            Text("\(matchingVenuesCount) Orte")
                                .font(.footnote)
                                .foregroundStyle(.secondary)
                        }
                    }

                    TextField("Sportstätte", text: $draft.venue)
                    TextField("Adresse", text: $draft.address)

                    if let bookingURL = selectedBookingURL {
                        Link(destination: bookingURL) {
                            Label(selectedBookingLabel ?? "Platzbuchung öffnen", systemImage: "arrow.up.right.square")
                                .font(.subheadline)
                        }
                    }

                    DatePicker("Beginn", selection: $draft.startsAt, in: Date.now...)
                    TextField("Dein Anzeigename", text: $draft.hostName)
                }

                Section {
                    DisclosureGroup("Weitere Angaben (optional)", isExpanded: $showOptionalDetails) {
                        TextField("Name (Standard: \(draft.sport.defaultRoundTitle))", text: $draft.title)
                        TextField(draft.sport.levelPlaceholder, text: $draft.level)
                        Stepper("\(draft.durationMinutes) Minuten", value: $draft.durationMinutes, in: 15...360, step: 15)
                        Stepper("\(draft.capacity) Gastplätze", value: $draft.capacity, in: 1...40)
                        Stepper(costEuro == 0 ? "Kostenlos" : "\(costEuro) € pro Person", value: $costEuro, in: 0...150)
                    }
                }

                if let error {
                    Section {
                        Text(error).foregroundStyle(.red)
                    }
                }

                Section {
                    Button {
                        Task { await create() }
                    } label: {
                        HStack {
                            Spacer()
                            Text(busy ? "Wird erstellt …" : "Runde erstellen")
                                .font(.headline)
                            Spacer()
                        }
                    }
                    .buttonStyle(.borderedProminent)
                    .disabled(!draft.canSubmit || busy)
                    .listRowInsets(EdgeInsets(top: 6, leading: 16, bottom: 6, trailing: 16))
                    .listRowBackground(Color.clear)
                } footer: {
                    Text("Nach dem Erstellen kannst du direkt den Einladungslink teilen.")
                }
            }
            .disabled(busy)
            .interactiveDismissDisabled(busy)
            .navigationTitle("Runde planen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button { dismiss() } label: { Image(systemName: "xmark") }
                        .disabled(busy)
                        .accessibilityLabel("Abbrechen")
                }
            }
            .sheet(isPresented: $showVenuePicker) {
                VenuePickerSheet(sport: draft.sport) { venue in
                    draft.venue = venue.name
                    draft.address = venue.address
                    selectedBookingURL = venue.bookingURL
                    selectedBookingLabel = venue.bookingLabel
                }
            }
            .onAppear {
                guard !initialized else { return }
                initialized = true
                if let prefill {
                    draft.sport = prefill.sport
                    draft.venue = prefill.venue
                    draft.address = prefill.address
                    selectedBookingURL = prefill.bookingURL
                    selectedBookingLabel = prefill.bookingLabel
                } else {
                    draft.sport = initialSport
                }
            }
            .onChange(of: costEuro) { _, newValue in
                draft.costCents = newValue * 100
            }
        }
    }

    private func create() async {
        guard !busy, draft.canSubmit else { return }
        busy = true
        error = nil
        defer { busy = false }
        do {
            let roundId = try await api.create(draft)
            onCreate(roundId)
        } catch {
            self.error = error.localizedDescription
        }
    }
}

private struct VenuePickerSheet: View {
    let sport: Sport
    let onSelect: (SportVenue) -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var query = ""
    @State private var accessFilter: VenueAccess?

    private var matches: [SportVenue] {
        SportVenueCatalog.venues(for: sport, access: accessFilter, query: query)
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Picker("Zugang", selection: $accessFilter) {
                        Text("Alle").tag(nil as VenueAccess?)
                        ForEach(VenueAccess.allCases) { access in
                            Text(access.title).tag(Optional(access))
                        }
                    }
                    .pickerStyle(.segmented)
                }

                Section {
                    if matches.isEmpty {
                        ContentUnavailableView(
                            "Kein Ort gefunden",
                            systemImage: "mappin.slash",
                            description: Text("Du kannst Sportstätte und Adresse auch frei eingeben.")
                        )
                    } else {
                        ForEach(matches) { venue in
                            Button {
                                onSelect(venue)
                                dismiss()
                            } label: {
                                VStack(alignment: .leading, spacing: 4) {
                                    HStack {
                                        Text(venue.name)
                                            .font(.headline)
                                            .foregroundStyle(.primary)
                                        Spacer()
                                        Text(venue.access.title)
                                            .font(.caption2.weight(.semibold))
                                            .foregroundStyle(.secondary)
                                    }
                                    Text("\(venue.district) · \(venue.address)")
                                        .font(.subheadline)
                                        .foregroundStyle(.secondary)
                                }
                                .padding(.vertical, 3)
                            }
                        }
                    }
                } header: {
                    Text("\(sport.title) · Berlin (\(matches.count))")
                }
            }
            .navigationTitle("Sportstätte wählen")
            .navigationBarTitleDisplayMode(.inline)
            .searchable(text: $query, prompt: "Verein, Bezirk oder Straße")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button { dismiss() } label: { Image(systemName: "xmark") }
                        .accessibilityLabel("Schließen")
                }
            }
        }
    }
}

struct RoundDetailView: View {
    let id: String
    let api: SportyAPI
    let onChange: () async -> Void

    @State private var detail: RoundDetails?
    @State private var name = ""
    @State private var loadError: String?
    @State private var actionError: String?
    @State private var feedbackMessage: String?
    @State private var busy = false
    @State private var confirmingCancel = false

    private var pendingRequests: [Participation] {
        detail?.requests.filter { $0.status == .pending } ?? []
    }

    private var decidedRequests: [Participation] {
        detail?.requests.filter { $0.status != .pending } ?? []
    }

    var body: some View {
        List {
            if let loadError { Section { RetryRow(message: loadError, retry: load) } }
            if let detail {
                Section {
                    RoundRow(
                        title: detail.group.title,
                        sport: detail.group.sport,
                        venue: detail.round.venue,
                        date: detail.round.startsAt,
                        status: detail.round.state == .cancelled
                            ? "Runde abgesagt"
                            : detail.isHost
                                ? (detail.round.openSpots == 0
                                    ? "Ausgebucht"
                                    : detail.round.openSpots == 1 ? "1 Platz frei" : "\(detail.round.openSpots) Plätze frei")
                                : detail.myRequest?.status.title,
                        statusTone: detail.round.state == .cancelled
                            ? .cancelled
                            : detail.myRequest?.status == .accepted ? .confirmed
                            : detail.myRequest?.status == .pending ? .attention : .neutral
                    )
                    LabeledContent("Adresse", value: detail.round.address)
                    LabeledContent("Gastgeber", value: detail.group.hostName)
                    LabeledContent("Spielniveau", value: detail.round.level)
                    LabeledContent("Dauer", value: "\(detail.round.durationMinutes) Minuten")
                    if detail.round.costCents > 0 {
                        LabeledContent(
                            "Kosten pro Person",
                            value: (Double(detail.round.costCents) / 100).formatted(.currency(code: "EUR"))
                        )
                    }
                }

                if let feedbackMessage {
                    Section {
                        Label(feedbackMessage, systemImage: "checkmark.circle.fill")
                            .foregroundStyle(.green)
                    }
                }
                if let actionError {
                    Section {
                        Text(actionError).foregroundStyle(.red)
                    }
                }

                if detail.isHost {
                    hostControls(detail)
                } else {
                    guestControls(detail)
                }

                Section("Teilen") {
                    ShareLink(item: RoundLink.invitation(id)) {
                        Label("Einladung teilen", systemImage: "square.and.arrow.up")
                    }
                    if detail.isHost && detail.round.upcoming {
                        Button {
                            Task {
                                await mutate(successNotice: "Im Sport-Feed geteilt.") {
                                    try await api.shareRound(id)
                                }
                            }
                        } label: {
                            Label("Im Sport-Feed teilen", systemImage: "megaphone")
                        }
                        .disabled(busy)
                    }
                }
            } else if loadError == nil {
                Section { ProgressView("Runde wird geladen …") }
            }
        }
        .navigationTitle("Rundendetails")
        .navigationBarTitleDisplayMode(.inline)
        .task(id: id) { await load() }
        .refreshable { await load() }
        .confirmationDialog(
            "Runde wirklich absagen?",
            isPresented: $confirmingCancel,
            titleVisibility: .visible
        ) {
            Button("Runde absagen", role: .destructive) {
                Task {
                    await mutate(successNotice: "Runde wurde abgesagt.") {
                        try await api.cancel(id)
                    }
                }
            }
            Button("Zurück", role: .cancel) {}
        } message: {
            if let detail {
                Text("\(detail.group.title) am \(detail.round.startsAt.formatted(date: .abbreviated, time: .shortened)) (\(detail.round.venue)) wird für alle Teilnehmenden abgesagt.")
            }
        }
    }

    @ViewBuilder
    private func hostControls(_ detail: RoundDetails) -> some View {
        if !pendingRequests.isEmpty && detail.round.upcoming {
            Section("Offene Anfragen (\(pendingRequests.count))") {
                ForEach(pendingRequests) { request in
                    VStack(alignment: .leading, spacing: 8) {
                        HStack {
                            Text(request.name).font(.headline)
                            Spacer()
                            Text("Offen")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(.orange)
                        }
                        HStack(spacing: 10) {
                            Button("Zusagen") {
                                change(.accept, request, notice: "\(request.name) zugesagt.")
                            }
                            .buttonStyle(.borderedProminent)
                            .disabled(detail.round.openSpots == 0 || busy)

                            Button("Ablehnen", role: .destructive) {
                                change(.decline, request, notice: "Anfrage von \(request.name) abgelehnt.")
                            }
                            .buttonStyle(.bordered)
                            .disabled(busy)
                        }
                        .controlSize(.small)
                    }
                    .padding(.vertical, 2)
                }
            }
        }

        Section("Teilnehmende") {
            if detail.requests.isEmpty {
                Text("Noch keine Platzanfragen.").foregroundStyle(.secondary)
            } else if decidedRequests.isEmpty {
                Text("Noch keine bestätigten Zusagen.").foregroundStyle(.secondary)
            } else {
                ForEach(decidedRequests) { request in
                    HStack {
                        Text(request.name).font(.headline)
                        Spacer()
                        Text(request.status == .accepted ? "Bestätigt" : request.status.title)
                            .font(.subheadline)
                            .foregroundStyle(request.status == .accepted ? .green : .secondary)
                    }
                }
            }
        }

        if detail.round.upcoming {
            Section {
                Button("Runde absagen", role: .destructive) {
                    confirmingCancel = true
                }
                .disabled(busy)
            }
        }
    }

    @ViewBuilder
    private func guestControls(_ detail: RoundDetails) -> some View {
        Section("Teilnahme") {
            if detail.round.state == .cancelled {
                Label("Diese Runde wurde abgesagt.", systemImage: "xmark.circle.fill")
                    .foregroundStyle(.red)
            } else {
                if let request = detail.myRequest {
                    Label(
                        request.status.title,
                        systemImage: request.status == .accepted ? "checkmark.circle.fill" : "clock.fill"
                    )
                    .font(.headline)
                    .foregroundStyle(request.status == .accepted ? .green : .orange)

                    if detail.round.upcoming && (request.status == .pending || request.status == .accepted) {
                        Button("Teilnahme zurückziehen", role: .destructive) {
                            change(.withdraw, request, notice: "Teilnahme zurückgezogen.")
                        }
                        .disabled(busy)
                    }
                }
                if detail.round.upcoming && detail.round.openSpots > 0 &&
                    (detail.myRequest == nil || detail.myRequest?.status == .withdrawn) {
                    TextField("Dein Anzeigename", text: $name).disabled(busy)
                    Button(busy ? "Wird angefragt …" : "Platz anfragen") {
                        Task {
                            await mutate(successNotice: "Anfrage abgeschickt – wartet auf Zusage.") {
                                try await api.requestSpot(id, name: name)
                            }
                        }
                    }
                    .buttonStyle(.borderedProminent)
                    .disabled(busy || name.trimmingCharacters(in: .whitespacesAndNewlines).count < 2)
                } else if detail.round.upcoming && detail.round.openSpots == 0 && detail.myRequest == nil {
                    Text("Alle Plätze sind belegt.").foregroundStyle(.secondary)
                }
            }
        }
    }

    private func change(_ action: SportyAPI.Action, _ request: Participation, notice: String) {
        Task {
            await mutate(successNotice: notice) {
                try await api.decide(action, round: id, request: request.id)
            }
        }
    }

    private func mutate(successNotice: String? = nil, _ operation: () async throws -> Void) async {
        guard !busy else { return }
        busy = true
        actionError = nil
        feedbackMessage = nil
        defer { busy = false }
        do {
            try await operation()
            await load()
            await onChange()
            feedbackMessage = successNotice
        } catch {
            actionError = error.localizedDescription
        }
    }

    private func load() async {
        do {
            detail = try await api.details(id)
            loadError = nil
        } catch {
            if !Task.isCancelled { loadError = error.localizedDescription }
        }
    }
}
