import SwiftUI

/// What a parent has to know before the first chat, and where they agree to AI or not.
struct BeforeScreen: View {
    @Environment(Account.self) private var account
    @State var agreed: Bool
    @State private var problem: String?
    @State private var path: [Question] = []

    private enum Question { case teens, hopes, voice }

    var body: some View {
        NavigationStack(path: $path) {
            VStack(alignment: .leading, spacing: 20) {
                part("Camic is an AI", "It doesn't replace a doctor or anyone else who knows your family, and it can be wrong. Talk to a doctor before you decide anything about health.")
                part("Your chats are private", "Your teen can't see them. Leave out names, so nobody can be recognised.")
                part("Some things need more than a chat", "If someone may be in danger, Camic stops and shows who to call.")
                AIChoice(agreed: $agreed)
                StatisticsChoice(statistics: account.statistics)
                Problem(text: problem)
            }
            .page(PageHeader(title: "Before we start", color: Look.blue, object: "door")) {
                MainButton("Continue") {
                    do {
                        try await account.agree(agreed)
                        problem = nil
                        path = [.teens]
                    } catch { problem = reason(error) }
                }
            }
            .toolbar { GetHelpButton() }
            .navigationDestination(for: Question.self) { question in
                switch question {
                case .teens: TeensScreen { path.append(.hopes) }
                case .hopes: HopesScreen(isFirst: true) { path.append(.voice) }
                case .voice: VoiceScreen(isFirst: true) { account.finishBefore(startChat: $0) }
                }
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

/// Off until they turn it on. What it says has to be all that Statistics counts.
struct StatisticsChoice: View {
    @Bindable var statistics: Statistics

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Toggle("Count how I use the app, so it can get better", isOn: $statistics.isOn).card()
            Text("We count which tabs you open and how many chats you start and finish. Never what you write, who it's about, where you are, or that you opened Get help. You can change this any time.")
                .font(.footnote)
                .foregroundStyle(Look.quietText)
                .padding(.horizontal, 16)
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
