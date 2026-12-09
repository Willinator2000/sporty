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
                        Text("Füge einen gültigen Sporty-Einladungslink ein.").foregroundStyle(.secondary)
                    }
                }
            }
            .navigationTitle("Einladung öffnen")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Öffnen") { if let id { onOpen(id) } }.disabled(id == nil)
                }
            }
        }
    }
}

struct CreateRoundView: View {
    let api: SportyAPI
    let onCreate: (String) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var draft = RoundDraft()
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        NavigationStack {
            Form {
                Section("Runde") {
                    Picker("Sportart", selection: $draft.sport) {
                        ForEach(Sport.allCases) { Text($0.title).tag($0) }
                    }
                    TextField("Name der Runde", text: $draft.title)
                    TextField("Dein Anzeigename", text: $draft.hostName)
                    TextField("Spielniveau", text: $draft.level)
                }
                Section("Treffpunkt") {
                    TextField("Sportstätte", text: $draft.venue)
                    TextField("Adresse", text: $draft.address)
                    DatePicker("Beginn", selection: $draft.startsAt, in: Date.now...)
                    Stepper("\(draft.durationMinutes) Minuten", value: $draft.durationMinutes, in: 15...360, step: 15)
                    Stepper("\(draft.capacity) Gastplätze", value: $draft.capacity, in: 1...40)
                }
                if let error { Section { Text(error).foregroundStyle(.red) } }
                Section {
                    Button(busy ? "Wird erstellt …" : "Runde erstellen") { Task { await create() } }
                        .disabled(!draft.canSubmit)
                } footer: {
                    Text("Teile nach dem Erstellen den Einladungslink mit deiner Gruppe.")
                }
            }
            .disabled(busy)
            .interactiveDismissDisabled(busy)
            .navigationTitle("Runde planen")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() }.disabled(busy) }
            }
        }
    }

    private func create() async {
        guard !busy, draft.canSubmit else { return }
        busy = true
        error = nil
        defer { busy = false }
        do { onCreate(try await api.create(draft)) }
        catch { self.error = error.localizedDescription }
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
    @State private var busy = false
    @State private var confirmingCancel = false

    var body: some View {
        List {
            if let loadError { Section { RetryRow(message: loadError, retry: load) } }
            if let detail {
                Section {
                    RoundRow(title: detail.group.title, sport: detail.group.sport.title,
                             venue: detail.round.venue, date: detail.round.startsAt,
                             status: detail.round.state == .cancelled ? "Runde abgesagt" : nil)
                    LabeledContent("Adresse", value: detail.round.address)
                    LabeledContent("Gastgeber", value: detail.group.hostName)
                    LabeledContent("Spielniveau", value: detail.round.level)
                    LabeledContent("Dauer", value: "\(detail.round.durationMinutes) Minuten")
                    if detail.round.costCents > 0 {
                        LabeledContent("Kosten pro Person", value: (Double(detail.round.costCents) / 100).formatted(.currency(code: "EUR")))
                    }
                }
                if let actionError { Section { Text(actionError).foregroundStyle(.red) } }
                if detail.isHost { hostControls(detail) } else { guestControls(detail) }
                Section {
                    ShareLink(item: RoundLink.invitation(id)) { Label("Einladung teilen", systemImage: "square.and.arrow.up") }
                }
            } else if loadError == nil {
                Section { ProgressView("Runde wird geladen …") }
            }
        }
        .navigationTitle("Rundendetails")
        .task(id: id) { await load() }
        .refreshable { await load() }
        .confirmationDialog("Runde wirklich absagen?", isPresented: $confirmingCancel, titleVisibility: .visible) {
            Button("Runde absagen", role: .destructive) { Task { await mutate { try await api.cancel(id) } } }
        }
    }

    @ViewBuilder
    private func hostControls(_ detail: RoundDetails) -> some View {
        Section("Teilnehmende") {
            if detail.requests.isEmpty { Text("Noch keine Platzanfragen.").foregroundStyle(.secondary) }
            ForEach(detail.requests) { request in
                VStack(alignment: .leading, spacing: 8) {
                    Text(request.name).font(.headline)
                    Text(request.status == .accepted ? "Bestätigt" : request.status.title)
                        .font(.subheadline).foregroundStyle(.secondary)
                    if request.status == .pending && detail.round.upcoming {
                        HStack {
                            Button("Zusagen") { change(.accept, request) }.disabled(detail.round.openSpots == 0)
                            Button("Ablehnen", role: .destructive) { change(.decline, request) }
                        }
                        .buttonStyle(.bordered)
                        .disabled(busy)
                    }
                }
            }
        }
        if detail.round.upcoming {
            Section {
                Button("Runde absagen", role: .destructive) { confirmingCancel = true }.disabled(busy)
            }
        }
    }

    @ViewBuilder
    private func guestControls(_ detail: RoundDetails) -> some View {
        Section("Teilnahme") {
            if let request = detail.myRequest, detail.round.state == .scheduled {
                Text(request.status.title).font(.headline)
                if detail.round.upcoming && (request.status == .pending || request.status == .accepted) {
                    Button("Teilnahme zurückziehen", role: .destructive) { change(.withdraw, request) }.disabled(busy)
                }
            }
            if detail.round.upcoming && detail.round.openSpots > 0 &&
                (detail.myRequest == nil || detail.myRequest?.status == .withdrawn) {
                TextField("Dein Anzeigename", text: $name).disabled(busy)
                Button(busy ? "Wird angefragt …" : "Platz anfragen") {
                    Task { await mutate { try await api.requestSpot(id, name: name) } }
                }
                .disabled(busy || name.trimmingCharacters(in: .whitespacesAndNewlines).count < 2)
            } else if detail.round.upcoming && detail.round.openSpots == 0 && detail.myRequest == nil {
                Text("Alle Plätze sind belegt.")
            }
        }
    }

    private func change(_ action: SportyAPI.Action, _ request: Participation) {
        Task { await mutate { try await api.decide(action, round: id, request: request.id) } }
    }

    private func mutate(_ operation: () async throws -> Void) async {
        guard !busy else { return }
        busy = true
        actionError = nil
        defer { busy = false }
        do {
            try await operation()
            await load()
            await onChange()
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
