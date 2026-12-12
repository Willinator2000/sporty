import EventKit
import EventKitUI
import SwiftUI
import UIKit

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
                Section("Sporty-Einladungslink") {
                    TextField("https://sporty-app.de/r/…", text: $link)
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                        .keyboardType(.URL)
                    if !link.isEmpty && id == nil {
                        Text("Füge einen gültigen Sporty-Einladungslink ein.")
                            .foregroundStyle(.secondary)
                    }
                }
                Section {
                    SportyPrimaryButton(title: "Einladung öffnen", systemImage: "link", tint: SportyAppState.shared.effectiveAccent, disabled: id == nil) {
                        if let id { onOpen(id) }
                    }
                    .listRowInsets(EdgeInsets(top: 6, leading: 0, bottom: 6, trailing: 0))
                    .listRowBackground(Color.clear)
                }
            }
            .navigationTitle("Einladung öffnen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button { dismiss() } label: { Image(systemName: "xmark") }
                        .accessibilityLabel("Abbrechen")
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
    @State private var appState = SportyAppState.shared
    @State private var draft = RoundDraft()
    @State private var selectedBookingURL: URL?
    @State private var selectedBookingLabel: String?
    @State private var showVenuePicker = false
    @State private var showOptionalDetails = false
    @State private var costEuro = 0
    @State private var busy = false
    @State private var error: String?
    @State private var initialized = false

    private var sportAccent: Color {
        draft.sport.resolvedTint(selectedTeamId: appState.selectedTeams[draft.sport.rawValue])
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

                    // Fixed UX-11: explicit sport accent instead of default system blue!
                    Button {
                        SportyHaptics.selection()
                        showVenuePicker = true
                    } label: {
                        HStack {
                            Label("Berliner Sportstätte wählen", systemImage: "mappin.and.ellipse")
                                .foregroundStyle(sportAccent)
                            Spacer()
                            Text("Alle Orte")
                                .font(.footnote.weight(.medium))
                                .foregroundStyle(.secondary)
                            Image(systemName: "chevron.right")
                                .font(.caption2.weight(.semibold))
                                .foregroundStyle(.secondary)
                        }
                    }
                    .buttonStyle(.plain)

                    TextField("Sportstätte", text: $draft.venue)
                    TextField("Adresse", text: $draft.address)

                    if let bookingURL = selectedBookingURL {
                        Link(destination: bookingURL) {
                            Label(selectedBookingLabel ?? "Platzbuchung öffnen", systemImage: "arrow.up.right.square")
                                .font(.subheadline.weight(.medium))
                                .foregroundStyle(sportAccent)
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
                        Text(error).foregroundStyle(SportyTheme.danger)
                    }
                }

                Section {
                    SportyPrimaryButton(
                        title: busy ? "Wird erstellt …" : "Runde erstellen",
                        systemImage: "calendar.badge.plus",
                        tint: sportAccent,
                        busy: busy,
                        disabled: !draft.canSubmit
                    ) {
                        Task { await create() }
                    }
                    .listRowInsets(EdgeInsets(top: 6, leading: 0, bottom: 6, trailing: 0))
                    .listRowBackground(Color.clear)
                } footer: {
                    Text("Nach dem Erstellen kannst du direkt den Einladungslink teilen.")
                }
            }
            .tint(sportAccent)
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
                VenuePickerSheet(api: api, sport: draft.sport, accent: sportAccent) { venue in
                    draft.venue = venue.name
                    draft.address = venue.address
                    selectedBookingURL = venue.bookingURL
                    selectedBookingLabel = venue.bookingLabel
                }
                .tint(sportAccent)
            }
            .onAppear {
                guard !initialized else { return }
                initialized = true
                if draft.hostName.isEmpty { draft.hostName = appState.displayName }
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
        if appState.isDemoMode {
            error = "Zum Speichern einer echten Runde bitte den Demo-Modus in den Einstellungen ausschalten."
            return
        }
        do {
            let roundId = try await api.create(draft)
            if appState.displayName.isEmpty { appState.displayName = draft.hostName }
            SportyHaptics.notify(.success)
            onCreate(roundId)
        } catch {
            self.error = error.localizedDescription
        }
    }
}

// MARK: - Live Venue Picker Sheet (Fixes UX-11: High-Contrast Text + All 2,200+ Live Berlin Venues!)

private struct VenuePickerSheet: View {
    let api: SportyAPI
    let sport: Sport
    let accent: Color
    let onSelect: (SportVenue) -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var query = ""
    @State private var accessFilter: VenueAccess?
    @State private var liveVenues: [SportVenue]?
    @State private var totalCount: Int?
    @State private var loading = false

    private var matches: [SportVenue] {
        let base = liveVenues ?? SportVenueCatalog.venues(for: sport, access: accessFilter, query: query)
        return base.filter { $0.matches(sport: sport, access: accessFilter, query: query) }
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
                        ContentUnavailableView {
                            Label("Kein Ort gefunden", systemImage: "mappin.slash")
                        } description: {
                            Text("Du kannst Sportstätte und Adresse auch frei eingeben.")
                        } actions: {
                            if accessFilter != nil || !query.isEmpty {
                                Button("Filter zurücksetzen") {
                                    accessFilter = nil
                                    query = ""
                                }
                                .buttonStyle(.borderedProminent)
                                .tint(accent)
                            }
                        }
                    } else {
                        ForEach(matches.prefix(120)) { venue in
                            Button {
                                SportyHaptics.selection()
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
                                            .foregroundStyle(accent)
                                            .padding(.horizontal, 8)
                                            .padding(.vertical, 3)
                                            .background(accent.opacity(0.14), in: .capsule)
                                    }
                                    Text("\(venue.district) · \(venue.address)")
                                        .font(.subheadline)
                                        .foregroundStyle(.secondary)
                                }
                                .padding(.vertical, 4)
                                .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                        }
                    }
                } header: {
                    HStack {
                        Text("\(sport.title) · Berlin (\(totalCount ?? matches.count))")
                        if loading { ProgressView().controlSize(.mini) }
                    }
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
            .task(id: "\(sport.rawValue)-\(accessFilter?.rawValue ?? "all")-\(query)") {
                loading = true
                defer { loading = false }
                if let result = try? await api.venues(city: "Berlin", sport: sport, access: accessFilter, query: query, limit: 250) {
                    liveVenues = result.venues
                    totalCount = result.total
                }
            }
        }
    }
}

// MARK: - Follow-Up Round Sheet ("Nächsten Termin planen" via POST /api/groups/:groupId/rounds)

private struct ScheduleNextRoundSheet: View {
    let api: SportyAPI
    let groupId: String
    let groupTitle: String
    let sport: Sport
    let baseRound: Appointment
    let onCreated: (String) -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var startsAt = Date.now.addingTimeInterval(3600 * 24 * 7)
    @State private var venue = ""
    @State private var address = ""
    @State private var level = ""
    @State private var durationMinutes = 60
    @State private var capacity = 3
    @State private var costEuro = 0
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        NavigationStack {
            Form {
                Section("Folgetermin für \(groupTitle)") {
                    DatePicker("Neuer Beginn", selection: $startsAt, in: Date.now...)
                    TextField("Sportstätte", text: $venue)
                    TextField("Adresse", text: $address)
                    TextField("Niveau", text: $level)
                    Stepper("\(durationMinutes) Minuten", value: $durationMinutes, in: 15...360, step: 15)
                    Stepper("\(capacity) Gastplätze", value: $capacity, in: 1...40)
                    Stepper(costEuro == 0 ? "Kostenlos" : "\(costEuro) € pro Person", value: $costEuro, in: 0...150)
                }

                if let error {
                    Section { Text(error).foregroundStyle(SportyTheme.danger) }
                }

                Section {
                    SportyPrimaryButton(
                        title: busy ? "Wird geplant …" : "Folgetermin speichern",
                        systemImage: "calendar.badge.plus",
                        tint: sport.tintColor,
                        busy: busy,
                        disabled: venue.trimmingCharacters(in: .whitespaces).count < 2 || address.trimmingCharacters(in: .whitespaces).count < 3
                    ) {
                        Task { await submit() }
                    }
                    .listRowInsets(EdgeInsets(top: 6, leading: 0, bottom: 6, trailing: 0))
                    .listRowBackground(Color.clear)
                }
            }
            .navigationTitle("Nächsten Termin planen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button { dismiss() } label: { Image(systemName: "xmark") }.disabled(busy)
                }
            }
            .onAppear {
                venue = baseRound.venue
                address = baseRound.address
                level = baseRound.level
                durationMinutes = baseRound.durationMinutes
                capacity = max(1, baseRound.openSpots + 1)
                costEuro = baseRound.costCents / 100
                startsAt = max(Date.now.addingTimeInterval(3600), baseRound.startsAt.addingTimeInterval(3600 * 24 * 7))
            }
        }
    }

    private func submit() async {
        busy = true
        error = nil
        defer { busy = false }
        do {
            let payload = NextRoundPayload(
                startsAt: startsAt,
                durationMinutes: durationMinutes,
                venue: venue.trimmingCharacters(in: .whitespacesAndNewlines),
                address: address.trimmingCharacters(in: .whitespacesAndNewlines),
                level: level.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "Alle Niveaus" : level.trimmingCharacters(in: .whitespacesAndNewlines),
                capacity: capacity,
                costCents: costEuro * 100
            )
            let newRoundId = try await api.scheduleNextRound(groupId: groupId, payload: payload)
            SportyHaptics.notify(.success)
            dismiss()
            onCreated(newRoundId)
        } catch {
            self.error = error.localizedDescription
        }
    }
}

// MARK: - Native EventKit Calendar Export Sheet

private struct CalendarEventEditorSheet: UIViewControllerRepresentable {
    let title: String
    let location: String
    let startDate: Date
    let durationMinutes: Int
    let notes: String

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIViewController(context: Context) -> EKEventEditViewController {
        let store = EKEventStore()
        let event = EKEvent(eventStore: store)
        event.title = title
        event.location = location
        event.startDate = startDate
        event.endDate = startDate.addingTimeInterval(TimeInterval(durationMinutes * 60))
        event.notes = notes

        let controller = EKEventEditViewController()
        controller.eventStore = store
        controller.event = event
        controller.editViewDelegate = context.coordinator
        return controller
    }

    func updateUIViewController(_ uiViewController: EKEventEditViewController, context: Context) {}

    final class Coordinator: NSObject, EKEventEditViewDelegate {
        nonisolated func eventEditViewController(_ controller: EKEventEditViewController, didCompleteWith action: EKEventEditViewAction) {
            Task { @MainActor in
                controller.dismiss(animated: true)
            }
        }
    }
}

// MARK: - Round Detail View (Host + Guest + Follow-Up + Calendar + Copy Link)

struct RoundDetailView: View {
    let id: String
    let api: SportyAPI
    let onChange: () async -> Void
    var onOpenRound: ((String) -> Void)? = nil

    @State private var appState = SportyAppState.shared
    @State private var detail: RoundDetails?
    @State private var name = ""
    @State private var loadError: String?
    @State private var actionError: String?
    @State private var feedbackMessage: String?
    @State private var busy = false
    @State private var confirmingCancel = false
    @State private var showNextRoundSheet = false
    @State private var showCalendarSheet = false

    private var pendingRequests: [Participation] {
        detail?.requests.filter { $0.status == .pending } ?? []
    }

    private var decidedRequests: [Participation] {
        detail?.requests.filter { $0.status != .pending } ?? []
    }

    var body: some View {
        List {
            if let loadError { Section { RetryRow(message: loadError, retry: load) } }
            if appState.isDemoMode && (id == "demo-r1" || id == "demo-r2") {
                Section("Demo · Beispielrunde") {
                    if id == "demo-r1" {
                        Text("Tennis-Doppel im Grunewald")
                        Text("LTTC „Rot-Weiß“ e. V.")
                        Label("Du organisierst · 1 offene Anfrage", systemImage: "person.2")
                    } else {
                        Text("BJJ Sunday Open Mat")
                        Text("BJJ Akademie Berlin")
                        Label("Dein Platz ist bestätigt", systemImage: "checkmark.circle")
                    }
                    Text("Schalte den Demo-Modus aus, um echte Runden zu erstellen und zu verwalten.")
                        .foregroundStyle(.secondary)
                }
            } else if let detail {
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
                            .foregroundStyle(SportyTheme.confirmed)
                    }
                }
                if let actionError {
                    Section {
                        Text(actionError).foregroundStyle(SportyTheme.danger)
                    }
                }

                if detail.isHost {
                    hostControls(detail)
                } else {
                    guestControls(detail)
                }

                Section("Teilen & Kalender") {
                    ShareLink(item: RoundLink.invitation(id)) {
                        Label("Einladung teilen", systemImage: "square.and.arrow.up")
                    }

                    Button {
                        UIPasteboard.general.string = RoundLink.invitation(id).absoluteString
                        SportyHaptics.notify(.success)
                        feedbackMessage = "Einladungslink kopiert."
                    } label: {
                        Label("Einladungslink kopieren", systemImage: "doc.on.doc")
                    }

                    if detail.round.state != .cancelled {
                        Button {
                            SportyHaptics.selection()
                            showCalendarSheet = true
                        } label: {
                            Label("In Kalender speichern", systemImage: "calendar.badge.plus")
                        }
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

                if let next = detail.nextRound, let onOpenRound {
                    Section("Nächster Termin dieser Gruppe") {
                        Button {
                            onOpenRound(next.id)
                        } label: {
                            RoundRow(
                                title: detail.group.title,
                                sport: detail.group.sport,
                                venue: next.venue,
                                date: next.startsAt,
                                status: next.openSpots > 0 ? "\(next.openSpots) Plätze frei" : "Ausgebucht",
                                statusTone: next.openSpots > 0 ? .confirmed : .neutral
                            )
                        }
                        .buttonStyle(.plain)
                    }
                }
            } else if loadError == nil {
                Section { ProgressView("Runde wird geladen …") }
            }
        }
        .navigationTitle("Rundendetails")
        .navigationBarTitleDisplayMode(.inline)
        .task(id: id) {
            if name.isEmpty { name = appState.displayName }
            await load()
        }
        .refreshable { await load() }
        .sheet(isPresented: $showNextRoundSheet) {
            if let detail, let groupId = detail.group.id {
                ScheduleNextRoundSheet(
                    api: api,
                    groupId: groupId,
                    groupTitle: detail.group.title,
                    sport: detail.group.sport,
                    baseRound: detail.round
                ) { newId in
                    onOpenRound?(newId)
                }
            }
        }
        .sheet(isPresented: $showCalendarSheet) {
            if let detail {
                CalendarEventEditorSheet(
                    title: "\(detail.group.sport.shortTitle): \(detail.group.title)",
                    location: "\(detail.round.venue), \(detail.round.address)",
                    startDate: detail.round.startsAt,
                    durationMinutes: detail.round.durationMinutes,
                    notes: "Sporty Spielrunde · Einladung: \(RoundLink.invitation(id).absoluteString)"
                )
            }
        }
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
                    VStack(alignment: .leading, spacing: 10) {
                        HStack {
                            Text(request.name).font(.headline)
                            Spacer()
                            Text("Offen")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(SportyTheme.pending)
                        }
                        HStack(spacing: 10) {
                            SportyPrimaryButton(
                                title: "Zusagen",
                                systemImage: "checkmark",
                                tint: detail.group.sport.tintColor,
                                disabled: detail.round.openSpots == 0 || busy
                            ) {
                                change(.accept, request, notice: "\(request.name) zugesagt.")
                            }

                            SportySecondaryButton(title: "Ablehnen", systemImage: "xmark", tint: SportyTheme.danger) {
                                change(.decline, request, notice: "Anfrage von \(request.name) abgelehnt.")
                            }
                            .disabled(busy)
                        }
                    }
                    .padding(.vertical, 4)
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
                            .foregroundStyle(request.status == .accepted ? SportyTheme.confirmed : .secondary)
                    }
                }
            }
        }

        Section("Verwaltung") {
            if detail.group.id != nil {
                Button {
                    SportyHaptics.selection()
                    showNextRoundSheet = true
                } label: {
                    Label("Nächsten Termin planen", systemImage: "calendar.badge.plus")
                }
                .disabled(busy)
            }

            if detail.round.upcoming {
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
                    .foregroundStyle(SportyTheme.danger)
            } else {
                if let request = detail.myRequest {
                    Label(
                        request.status.title,
                        systemImage: request.status == .accepted ? "checkmark.circle.fill" : "clock.fill"
                    )
                    .font(.headline)
                    .foregroundStyle(request.status == .accepted ? SportyTheme.confirmed : SportyTheme.pending)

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
                    SportyPrimaryButton(
                        title: busy ? "Wird angefragt …" : "Platz anfragen",
                        systemImage: "person.badge.plus",
                        tint: detail.group.sport.tintColor,
                        busy: busy,
                        disabled: name.trimmingCharacters(in: .whitespacesAndNewlines).count < 2
                    ) {
                        Task {
                            await mutate(successNotice: "Anfrage abgeschickt – wartet auf Zusage.") {
                                try await api.requestSpot(id, name: name)
                            }
                        }
                    }
                    .listRowInsets(EdgeInsets(top: 6, leading: 0, bottom: 6, trailing: 0))
                    .listRowBackground(Color.clear)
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
            SportyHaptics.notify(.success)
        } catch {
            actionError = error.localizedDescription
        }
    }

    private func load() async {
        do {
            if id == "demo-r1" || id == "demo-r2" { return }
            detail = try await api.details(id)
            loadError = nil
        } catch {
            if !Task.isCancelled { loadError = error.localizedDescription }
        }
    }
}
