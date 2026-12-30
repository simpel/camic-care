import MCP
import SwiftUI

/// What keeps coming back, counted from the moments. The parent decides whether it means anything.
struct PatternsScreen: View {
    @Environment(Account.self) private var account
    @Environment(\.isInFront) private var isInFront
    @State private var patterns: [Pattern]?
    @State private var problem: String?

    var body: some View {
        PatternsContent(patterns: patterns, problem: problem, answer: answer)
            .task(id: isInFront) { if isInFront { await load() } }
            .refreshable { await load() }
    }

    private func load() async {
        do {
            patterns = try await account.ask("patterns_list", as: PatternList.self).patterns
            problem = nil
        } catch is CancellationError {
        } catch {
            problem = reason(error)
        }
    }

    private func answer(_ pattern: Pattern, _ answer: Pattern.Answer) async {
        do {
            _ = try await account.ask("patterns_answer", ["key": .string(pattern.key), "answer": .string(answer.rawValue)], as: Answered.self)
            await load()
        } catch {
            problem = reason(error)
        }
    }
}

nonisolated private struct PatternList: Decodable, Sendable { let patterns: [Pattern] }
nonisolated private struct Answered: Decodable, Sendable { let saved: Bool }

struct PatternsContent: View {
    let patterns: [Pattern]?
    let problem: String?
    let answer: (Pattern, Pattern.Answer) async -> Void
    @State private var only: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text("Patterns").font(Look.bigTitle).accessibilityAddTraits(.isHeader)
            Text("What keeps coming back in the moments you've told me about. Only you know if it fits.")
            TeenFilter(only: $only)
            Problem(text: problem)
            if let patterns {
                let shown = patterns.filter { only == nil || $0.teenIds.contains(only ?? "") }
                ForEach(shown) { pattern in
                    PatternCard(pattern: pattern) { await answer(pattern, $0) }
                }
                if shown.isEmpty { Text("Nothing to show yet. It takes at least three moments that have something in common.").foregroundStyle(Look.quietText) }
            } else if problem == nil {
                ProgressView().frame(maxWidth: .infinity)
            }
        }
        .page()
    }
}

private struct PatternCard: View {
    let pattern: Pattern
    let answer: (Pattern.Answer) async -> Void
    @State private var isChanging = false

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(pattern.answer?.label ?? "Do you recognise this?").font(.subheadline).foregroundStyle(Look.quietText)
                Spacer()
                TeenTags(ids: pattern.teenIds)
            }
            Text(pattern.title).font(Look.subtitle)
            Text(pattern.text)
            if pattern.answer == nil || isChanging {
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 8) { choices }
                    VStack(alignment: .leading, spacing: 8) { choices }
                }
                .padding(.top, 4)
            } else {
                Button("Change my answer") { isChanging = true }.font(.subheadline.weight(.medium)).linkStyle()
            }
        }
        .card()
    }

    private var choices: some View {
        ForEach(Pattern.Answer.allCases, id: \.self) { choice in
            Button {
                Task {
                    await answer(choice)
                    isChanging = false
                }
            } label: {
                Text(choice.name).font(.headline).lineLimit(1).frame(minHeight: 30)
            }
            .buttonStyle(.bordered)
            .buttonBorderShape(.capsule)
            .accessibilityAddTraits(pattern.answer == choice ? .isSelected : [])
        }
    }
}
