import MCP
import SwiftUI

/// What keeps coming back, counted from the moments. The parent decides whether it means anything.
struct PatternsScreen: View {
    @Environment(Account.self) private var account
    @Environment(\.isInFront) private var isInFront
    @State private var found: Found?
    @State private var problem: String?

    var body: some View {
        PatternsContent(found: found, problem: problem)
            .task(id: isInFront) { if isInFront { await load() } }
            .refreshable { await load() }
    }

    private func load() async {
        do {
            found = try await account.ask("patterns_list", as: Found.self)
            problem = nil
        } catch is CancellationError {
        } catch {
            problem = reason(error)
        }
    }
}

nonisolated struct Found: Decodable, Sendable {
    let patterns: [Pattern]
    let underneath: [Underneath]
}

struct PatternsContent: View {
    let found: Found?
    let problem: String?
    @State private var only: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 32) {
            TeenFilter(only: $only)
            Problem(text: problem)
            if let found {
                let patterns = found.patterns.filter { isShown($0.teenIds) }
                if patterns.isEmpty {
                    Text("No pattern yet. It takes at least three moments that have something in common.").foregroundStyle(Look.quietText)
                } else {
                    // The ones they haven't answered first.
                    Rows(items: patterns.filter { $0.answer == nil } + patterns.filter { $0.answer != nil }) { pattern in
                        NavigationLink(value: Place.pattern(pattern)) { LinkRow(title: pattern.title, note: pattern.answer?.label ?? "Do you recognise this?", teenIds: pattern.teenIds) }
                    }
                    NavigationLink(value: Place.chat(.open(.lookBack))) { Text("Look back with me").softLabel() }
                }
                ForEach(found.underneath.filter { isShown($0.teenIds) }, id: \.teenIds) { UnderneathPart(underneath: $0) }
                Text("This only shows what you've told me. Only they know what it's like for them.").font(.footnote).foregroundStyle(Look.quietText)
            } else if problem == nil {
                ProgressView().frame(maxWidth: .infinity)
            }
        }
        .page(PageHeader(title: "Patterns"))
    }

    private func isShown(_ teenIds: [String]) -> Bool { only.map(teenIds.contains) ?? true }
}

/// One pattern with the latest moments behind it, and whether the parent recognises it.
struct PatternScreen: View {
    @State var pattern: Pattern
    @State private var moments: [Moment] = []
    @State private var isChanging = false
    @State private var problem: String?
    @Environment(Account.self) private var account

    #if DEBUG
        /// For Sample.
        init(pattern: Pattern, moments: [Moment]) {
            _pattern = State(initialValue: pattern)
            _moments = State(initialValue: moments)
        }
    #endif

    init(pattern: Pattern) {
        _pattern = State(initialValue: pattern)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 32) {
            Text(pattern.text)
            if !moments.isEmpty {
                Part(title: pattern.momentIds.count > latest.count ? "The latest \(latest.count) of \(pattern.momentIds.count)" : "The moments behind this") {
                    MomentRows(moments: moments) { $0.shortDay }
                }
            }
            if let answer = pattern.answer, !isChanging {
                VStack(alignment: .leading, spacing: 8) {
                    Text(answer == .no ? "Thanks. Then I'll leave it, unless it comes up a lot more." : "Thanks. I'll keep it in mind when we talk about goals.")
                    Button("Change my answer") { isChanging = true }.linkStyle()
                }
            } else {
                Part(title: "Do you recognise this?") {
                    ViewThatFits(in: .horizontal) {
                        HStack(spacing: 8) { choices }
                        VStack(spacing: 8) { choices }
                    }
                }
            }
            Problem(text: problem)
        }
        .page(PageHeader(title: pattern.title, teenIds: pattern.teenIds))
        .toolbar { GetHelpButton() }
        .task {
            guard moments.isEmpty else { return }
            do { moments = try await account.moments(["ids": .array(latest.map(Value.string))]) } catch { problem = reason(error) }
        }
    }

    private var latest: [String] { Array(pattern.momentIds.prefix(3)) }

    private var choices: some View {
        ForEach(Pattern.Answer.allCases, id: \.self) { choice in
            SoftButton(choice.name) { await say(choice) }.lineLimit(1).accessibilityAddTraits(pattern.answer == choice ? .isSelected : [])
        }
    }

    private func say(_ answer: Pattern.Answer) async {
        do {
            _ = try await account.ask("patterns_answer", ["key": .string(pattern.key), "answer": .string(answer.rawValue)], as: Done.self)
            pattern.answer = answer
            isChanging = false
            problem = nil
        } catch {
            problem = reason(error)
        }
    }
}

/// What the parent has found when they looked again.
private struct UnderneathPart: View {
    let underneath: Underneath

    var body: some View {
        Part(title: "What you found underneath", teenIds: underneath.teenIds) {
            Rows(items: underneath.reasons) { reason in
                HStack(alignment: .firstTextBaseline) {
                    Text(reason.title)
                    Spacer()
                    Text(reason.count == 1 ? "Once" : reason.count == 2 ? "Twice" : "\(reason.count) times").foregroundStyle(Look.quietText)
                }
                .accessibilityElement(children: .combine)
            }
        }
    }
}
