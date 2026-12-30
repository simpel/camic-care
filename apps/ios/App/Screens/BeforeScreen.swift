import SwiftUI

/// What a parent has to know before the first chat, and where they agree to AI or not.
struct BeforeScreen: View {
    @Environment(Account.self) private var account
    @State var agreed: Bool
    @State private var problem: String?
    @State private var isAddingTeens = false

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 20) {
                Text("Before we start").font(Look.title).accessibilityAddTraits(.isHeader)
                part("Camic is an AI", "It doesn't replace a doctor or anyone else who knows your family, and it can be wrong. Talk to a doctor before you decide anything about health.")
                part("Your chats are private", "Your teen can't see them. Leave out names, so nobody can be recognised.")
                part("Some things need more than a chat", "If someone may be in danger, Camic stops and shows who to call.")
                AIChoice(agreed: $agreed)
                Problem(text: problem)
            }
            .page {
                MainButton("Continue") {
                    do {
                        try await account.agree(agreed)
                        problem = nil
                        isAddingTeens = true
                    } catch { problem = reason(error) }
                }
            }
            .toolbar { GetHelpButton() }
            .navigationDestination(isPresented: $isAddingTeens) {
                TeensScreen { MainButton(account.teens.isEmpty ? "Skip for now" : "Continue") { account.finishBefore() } }
            }
        }
    }

    private func part(_ title: String, _ text: String) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(title).font(Look.subtitle).accessibilityAddTraits(.isHeader)
            Text(text).foregroundStyle(Look.quietText)
        }
    }
}

struct AIChoice: View {
    @Binding var agreed: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Toggle("Send what I write, including about health, to OpenAI, so Camic can answer me", isOn: $agreed).card()
            Text("Without it, Camic asks the same questions in words that are always the same, and no AI looks for signs of danger. You can change this any time.")
                .font(.footnote)
                .foregroundStyle(Look.quietText)
                .padding(.horizontal, 16)
        }
    }
}
