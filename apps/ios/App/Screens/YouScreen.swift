import SwiftUI

struct YouScreen: View {
    @Environment(Account.self) private var account
    @Environment(\.dismiss) private var dismiss
    @State private var market: Market?
    @State private var agreed = false
    @State private var isDeleting = false
    @State private var problem: String?

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 22) {
                Problem(text: problem)
                NavigationLink { TeensScreen() } label: {
                    LinkRow(title: "Who it's about", note: account.teens.isEmpty ? "Nobody added yet" : account.teens.map(\.nickname).formatted()).card()
                }
                AIChoice(agreed: $agreed)
                VStack(alignment: .leading, spacing: 8) {
                    LabeledContent("Country") {
                        Picker("Country", selection: $market) {
                            if market == nil { Text("Choose").tag(Market?.none) }
                            ForEach(Market.allCases, id: \.self) { Text($0.name).tag(Market?.some($0)) }
                        }
                        .labelsHidden()
                    }
                    .card()
                    Text("Decides which numbers you see under Get help.").font(.footnote).foregroundStyle(Look.quietText).padding(.horizontal, 16)
                }
                VStack(alignment: .leading, spacing: 8) {
                    VStack(alignment: .leading, spacing: 0) {
                        Button("Sign out") { Task { await account.signOut() } }.frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                        Divider().overlay(Look.line)
                        Button("Delete account", role: .destructive) { isDeleting = true }
                            .foregroundStyle(.red)
                            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                    }
                    .card()
                    Text("Deleting removes your chats, moments and goals, and who they are about, for good.").font(.footnote).foregroundStyle(Look.quietText).padding(.horizontal, 16)
                }
            }
            .page()
            .navigationTitle("You")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Close", systemImage: "xmark") { dismiss() } }
                ToolbarItem(placement: .primaryAction) { GetHelpButton() }
            }
            .confirmationDialog("Delete your account?", isPresented: $isDeleting, titleVisibility: .visible) {
                Button("Delete everything", role: .destructive) { save { try await account.deleteAccount() } }
            } message: {
                Text("Your chats, moments and goals are deleted for good. This can't be undone.")
            }
        }
        .onAppear { showSaved() }
        .onChange(of: agreed) { _, new in if new != profile?.aiAgreed { save { try await account.agree(new) } } }
        .onChange(of: market) { _, new in if let new, new != profile?.market { save { try await account.choose(new) } } }
    }

    private var profile: Profile? {
        if case .signedIn(let profile) = account.state { profile } else { nil }
    }

    private func showSaved() {
        agreed = profile?.aiAgreed ?? false
        market = profile?.market
    }

    private func save(_ change: @escaping () async throws -> Void) {
        problem = nil
        Task {
            do { try await change() } catch {
                problem = reason(error)
                showSaved()
            }
        }
    }
}
