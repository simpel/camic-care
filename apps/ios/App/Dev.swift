#if DEBUG
    import SwiftUI

    /// Signs in as one of the made-up people from `pnpm db:seed`, without a code. Only in debug builds, and only
    /// `pnpm dev` has the other end: apps/api/src/dev.ts.
    struct DevPeopleButton: View {
        @State private var isOpen = false

        var body: some View {
            // Not in the pictures of made-up content.
            if !ProcessInfo.processInfo.arguments.contains("-sample") {
                Button("Switch person (debug)") { isOpen = true }
                    .linkStyle()
                    .sheet(isPresented: $isOpen) { DevPeopleScreen() }
            }
        }
    }

    private struct DevPeopleScreen: View {
        @Environment(Account.self) private var account
        @Environment(\.dismiss) private var dismiss
        @State private var people: [DevPerson]?
        @State private var problem: String?

        var body: some View {
            NavigationStack {
                VStack(alignment: .leading, spacing: 12) {
                    if people == nil, problem == nil { ProgressView().accessibilityLabel("Loading") }
                    if people?.isEmpty == true { Text("Nobody here yet. Run pnpm db:seed, and open this again.") }
                    Problem(text: problem)
                    ForEach(people ?? []) { person in
                        Button { Task { await become(person) } } label: { LinkRow(title: person.name, note: person.about) }.card()
                    }
                }
                .page()
                .navigationTitle("Switch person")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar { Button("Close") { dismiss() } }
            }
            .task {
                do { people = try await account.api.devPeople() } catch { problem = "No answer from \(account.api.url.absoluteString). Is pnpm dev running?" }
            }
        }

        private func become(_ person: DevPerson) async {
            problem = nil
            do {
                try await account.become(person)
                dismiss()
            } catch { problem = reason(error) }
        }
    }

    nonisolated struct DevPerson: Decodable, Identifiable, Sendable {
        let email: String
        let name: String
        let about: String
        /// Hasn't been through the questions before the first chat.
        let isNew: Bool
        var id: String { email }
    }
#endif
