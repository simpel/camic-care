import MCP
import SwiftUI

/// What keeps coming back, counted from the moments. The parent decides whether it means anything.
struct PatternsScreen: View {
    @Environment(Account.self) private var account
    @Environment(\.isInFront) private var isInFront
    @State private var found: Found?
    @State private var moments: [Moment] = []
    @State private var problem: String?

    var body: some View {
        PatternsContent(found: found, moments: moments, problem: problem)
            .task(id: isInFront) { if isInFront { await load() } }
            .refreshable { await load() }
    }

    private func load() async {
        do {
            async let latest = account.moments(["limit": .int(100)])
            let new = try await account.ask("patterns_list", as: Found.self)
            moments = try await latest
            found = new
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
    let moments: [Moment]
    let problem: String?
    @State private var only: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 24) {
            TeenFilter(only: $only)
            Problem(text: problem)
            if let found {
                let shown = moments.filter { isShown($0.teenIds) }
                let patterns = found.patterns.filter { isShown($0.teenIds) }
                ForEach(patterns.filter { $0.answer == nil }) { PatternCard(pattern: $0) }
                if !shown.isEmpty { Timeline(moments: shown) }
                ForEach(patterns.filter { $0.answer != nil }) { PatternCard(pattern: $0) }
                if patterns.isEmpty { Text("No pattern yet. It takes at least three moments that have something in common.").foregroundStyle(Look.quietText) }
                ForEach(found.underneath.filter { isShown($0.teenIds) }, id: \.teenIds) { UnderneathCard(underneath: $0) }
                let helped = shown.filter { $0.followUp?.lead == .helped }.prefix(5)
                if !helped.isEmpty { Part(title: "What has gone better") { Carousel(items: Array(helped)) { HelpedCard(moment: $0) } } }
                Text("This only shows what you've told me. Only they know what it's like for them.").font(.footnote).foregroundStyle(Look.quietText)
            } else if problem == nil {
                ProgressView().frame(maxWidth: .infinity)
            }
        }
        .page(PageHeader(title: "Patterns", text: "What keeps happening between you, in the moments you've told me about.", color: Look.salmon, object: "door"))
    }

    private func isShown(_ teenIds: [String]) -> Bool { only.map(teenIds.contains) ?? true }
}

/// Leads to the pattern itself, where the parent says whether they recognise it.
struct PatternCard: View {
    let pattern: Pattern

    var body: some View {
        if let answer = pattern.answer {
            VStack(alignment: .leading, spacing: 14) {
                CardText(label: answer.label, title: pattern.title, text: pattern.text, teenIds: pattern.teenIds, picture: pattern.picture)
                Spacer(minLength: 0)
                NavigationLink(value: Place.pattern(pattern)) { Text("See the moments behind this").softLabel() }
            }
            .card(fills: true)
        } else {
            AskCard(label: "I'm still wondering", title: pattern.title, text: pattern.text, teenIds: pattern.teenIds, picture: pattern.picture) {
                NavigationLink(value: Place.pattern(pattern)) { Text("Tell me what you think").mainLabel() }.mainStyle()
            }
        }
    }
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
        VStack(alignment: .leading, spacing: 24) {
            Text(pattern.text)
            if !moments.isEmpty {
                VStack(alignment: .leading, spacing: 8) {
                    Text(pattern.momentIds.count > latest.count ? "The latest \(latest.count) of \(pattern.momentIds.count)" : "The moments behind this")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(Look.quietText)
                        .padding(.horizontal, 16)
                    MomentRows(moments: moments) { $0.shortDay }
                }
            }
            if let answer = pattern.answer, !isChanging {
                VStack(alignment: .leading, spacing: 8) {
                    Text(answer == .no ? "Thanks. Then I'll leave it, unless it comes up a lot more." : "Thanks. I'll keep it in mind when we talk about goals.")
                    Button("Change my answer") { isChanging = true }.fontWeight(.medium).linkStyle()
                }
                .card()
            } else {
                AskCard(label: "I'm checking with you", title: "Do you recognise this?") {
                    ViewThatFits(in: .horizontal) {
                        HStack(spacing: 8) { choices }
                        VStack(spacing: 8) { choices }
                    }
                }
            }
            Problem(text: problem)
        }
        .page(PageHeader(title: pattern.title, color: Look.blue, picture: pattern.picture, teenIds: pattern.teenIds))
        .toolbar { GetHelpButton() }
        .task {
            guard moments.isEmpty else { return }
            do { moments = try await account.moments(["ids": .array(latest.map(Value.string))]) } catch { problem = reason(error) }
        }
    }

    private var latest: [String] { Array(pattern.momentIds.prefix(3)) }

    private var choices: some View {
        ForEach(Pattern.Answer.allCases, id: \.self) { choice in
            SoftButton(choice.name, color: Look.card) { await say(choice) }.lineLimit(1).accessibilityAddTraits(pattern.answer == choice ? .isSelected : [])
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
private struct UnderneathCard: View {
    let underneath: Underneath

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            CardText(
                title: "\(underneath.count) times, you looked underneath",
                text: "First it felt like it was about you. Then you looked again. This is what you've found so far.", teenIds: underneath.teenIds
            )
            .padding(16)
            .background(Look.paleSalmon)
            VStack(spacing: 0) {
                ForEach(underneath.reasons, id: \.title) { reason in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(reason.title).font(Look.rowTitle)
                        Text(reason.count == 1 ? "Once" : reason.count == 2 ? "Twice" : "\(reason.count) times").font(.subheadline).foregroundStyle(Look.quietText)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.vertical, 10)
                    .accessibilityElement(children: .combine)
                    if reason.title != underneath.reasons.last?.title { Divider().overlay(Look.line) }
                }
            }
            .padding(.horizontal, 16)
        }
        .background(Look.card)
        .clipShape(.rect(cornerRadius: Look.radius))
    }
}

private struct HelpedCard: View {
    let moment: Moment

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            CardText(title: moment.title, text: moment.followUp?.happened, teenIds: moment.teenIds).padding(16).background(Look.blue)
            VStack(alignment: .leading, spacing: 14) {
                if let followUp = moment.followUp { Labelled(label: followUp.label, text: followUp.note, isBold: true) }
                Spacer(minLength: 0)
                NavigationLink(value: Place.moment(moment)) { Text("Open this moment").softLabel() }
            }
            .padding(16)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background(Look.card)
        .clipShape(.rect(cornerRadius: Look.radius))
    }
}
