import SwiftUI

/// What has helped this parent, how Camic has changed for them, and what is the same for everyone.
struct LearnedScreen: View {
    @Environment(Account.self) private var account
    @State private var learned: [Learned]?
    @State private var problem: String?

    var body: some View {
        LearnedContent(learned: learned, problem: problem) { advice in
            do {
                try await account.makeGoal(of: advice)
                await load()
            } catch {
                problem = reason(error)
            }
        }
        .task { await load() }
    }

    private func load() async {
        do {
            learned = try await account.learned()
            problem = nil
        } catch is CancellationError {
        } catch {
            problem = reason(error)
        }
    }
}

nonisolated private struct LearnedList: Decodable, Sendable { let learned: [Learned] }

extension Account {
    func learned() async throws -> [Learned] { try await ask("learned_list", as: LearnedList.self).learned }
}

struct LearnedContent: View {
    let learned: [Learned]?
    let problem: String?
    let makeGoal: (Learned) async -> Void
    @Environment(Account.self) private var account

    var body: some View {
        VStack(alignment: .leading, spacing: 32) {
            Problem(text: problem)
            if let learned {
                Part(title: "What has helped") {
                    if learned.isEmpty {
                        Text("Nothing yet. When you've told me at least twice that the same thing helped, you'll see it here.").foregroundStyle(Look.quietText)
                    } else {
                        Carousel(items: learned) { advice in LearnedCard(learned: advice) { await makeGoal(advice) } }
                    }
                }
            } else if problem == nil {
                ProgressView().frame(maxWidth: .infinity)
            }
            if let profile = account.profile {
                Part(title: "How I've adapted to you") {
                    VStack(spacing: 0) {
                        row(profile.tone == .gentle ? "Gentle" : "Straight to the point", "When something is hard, I start with \(profile.startsWith.name.lowercased())", .voice)
                        Divider().overlay(Look.line)
                        row(profile.questions == .few ? "A few questions at a time" : "More questions, at your own pace", "In chats about a moment", .voice)
                        Divider().overlay(Look.line)
                        row("What you'd like help with", profile.wishes.isEmpty ? "You haven't said yet" : profile.wishes.formatted(), .hopes)
                    }
                    .padding(.horizontal, 16)
                    .background(Look.card, in: .rect(cornerRadius: Look.radius))
                }
            }
            Labelled(label: "What never changes", text: "Checks for danger and the methods behind each question are the same for everyone.").card()
        }
        .page(PageHeader(title: "What I've learned about you", color: Look.salmon, object: "sofa"))
        .toolbar { GetHelpButton() }
    }

    private func row(_ title: String, _ note: String, _ place: Place) -> some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(Look.rowTitle)
                Text(note).font(.subheadline).foregroundStyle(Look.quietText)
            }
            Spacer(minLength: 0)
            NavigationLink("Change", value: place).linkStyle().accessibilityLabel("Change: \(title)")
        }
        .padding(.vertical, 10)
    }
}

extension Profile {
    /// What they would like help with, in words.
    var wishes: [String] { hopes.map(\.name) + [hopeNote].compactMap(\.self) }
}
