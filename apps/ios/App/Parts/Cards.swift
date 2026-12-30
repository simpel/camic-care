import SwiftUI

/// A part of a screen, with a way to all of it.
struct Part<Content: View>: View {
    let title: String
    var all: MainTab?
    var place: Place?
    @ViewBuilder let content: Content
    @Environment(\.tab) private var tab

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline) {
                Text(title).font(Look.subtitle).accessibilityAddTraits(.isHeader)
                Spacer()
                if let all {
                    Button("See all") { tab.wrappedValue = all }.linkStyle().accessibilityLabel("See all: \(title)")
                } else if let place {
                    NavigationLink("See all", value: place).linkStyle().accessibilityLabel("See all: \(title)")
                }
            }
            content
        }
    }
}

/// Cards side by side, with the next one peeking in. One alone gets the whole width.
struct Carousel<Item: Identifiable, Card: View>: View {
    let items: [Item]
    @ViewBuilder let card: (Item) -> Card
    @Environment(\.dynamicTypeSize) private var textSize

    var body: some View {
        if items.count > 1, !textSize.isAccessibilitySize {
            ScrollView(.horizontal) {
                HStack(alignment: .top, spacing: 12) {
                    ForEach(items) { item in
                        card(item).containerRelativeFrame(.horizontal) { width, _ in width * 0.82 }
                    }
                }
                // As tall as the tallest one.
                .fixedSize(horizontal: false, vertical: true)
                .scrollTargetLayout()
            }
            .scrollTargetBehavior(.viewAligned)
            .scrollIndicators(.hidden)
            .contentMargins(.horizontal, Look.margin, for: .scrollContent)
            .padding(.horizontal, -Look.margin)
        } else {
            // Large text needs the whole width, one under the other.
            VStack(spacing: 12) { ForEach(items) { card($0) } }
        }
    }
}

/// What a card says at its top: a small label, a title and some text.
struct CardText: View {
    var label: String?
    let title: String
    var text: String?
    var teenIds: [String] = []
    var isOnYellow = false
    var picture: URL?
    @Environment(\.dynamicTypeSize) private var textSize

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            words
            // Large text needs the whole width.
            if !textSize.isAccessibilitySize { Drawing(url: picture, size: 64) }
        }
    }

    private var words: some View {
        VStack(alignment: .leading, spacing: 6) {
            if let label {
                HStack(spacing: 8) {
                    TeenTags(ids: teenIds, isOnYellow: isOnYellow)
                    Text(label).font(.subheadline).foregroundStyle(isOnYellow ? Look.text : Look.quietText)
                }
                Text(title).font(Look.subtitle)
            } else {
                HStack(alignment: .top, spacing: 8) {
                    TeenTags(ids: teenIds, isOnYellow: isOnYellow)
                    Text(title).font(Look.subtitle)
                }
            }
            if let text { Text(text) }
        }
        .multilineTextAlignment(.leading)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// Something Camic asks. Yellow, so that it is seen first.
struct AskCard<Answers: View>: View {
    let label: String
    let title: String
    var text: String?
    var teenIds: [String] = []
    var picture: URL?
    @ViewBuilder let answers: Answers

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            CardText(label: label, title: title, text: text, teenIds: teenIds, isOnYellow: true, picture: picture)
            Spacer(minLength: 0)
            answers
        }
        .card(Look.yellow, fills: true)
    }
}

/// What has helped, and the advice that follows from it.
struct LearnedCard: View {
    let learned: Learned
    let makeGoal: () async -> Void
    @State private var source: Chat.Source?
    @Environment(\.tab) private var tab

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            CardText(title: learned.title, text: learned.text, teenIds: learned.teenIds).padding(16).background(Look.blue)
            VStack(alignment: .leading, spacing: 6) {
                Text("My advice to you").font(.subheadline).foregroundStyle(Look.quietText)
                Text(learned.advice).fontWeight(.semibold)
                Button("Where this comes from", systemImage: "info.circle") { source = learned.why }.font(.subheadline.weight(.medium)).linkStyle()
                Spacer(minLength: 0)
                if learned.isGoal {
                    SoftButton("See your goal") { tab.wrappedValue = .goals }
                } else {
                    SoftButton("Make this a goal", action: makeGoal)
                }
            }
            .padding(16)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background(Look.card)
        .clipShape(.rect(cornerRadius: Look.radius))
        .sheet(item: $source) { SourceSheet(source: $0, title: "Where this comes from") }
    }
}

/// The parent's goals in one card, to tick off, with a way to add one.
struct GoalList: View {
    let goals: [Goal]
    /// Asks how it went under the ones that are ticked off.
    let asks: Bool
    let tick: (Goal) -> Void

    var body: some View {
        VStack(spacing: 0) {
            ForEach(goals) { goal in
                row(goal)
                Divider().overlay(Look.line).padding(.leading, 52)
            }
            NavigationLink(value: Place.chat(.open(.newGoal))) {
                HStack {
                    Text("Add a goal")
                    Spacer()
                    Chevron()
                }
                .foregroundStyle(Look.text)
                .padding(.horizontal, 16)
                .frame(minHeight: 48)
                .contentShape(.rect)
            }
        }
        .padding(.vertical, 6)
        .background(Look.card, in: .rect(cornerRadius: Look.radius))
    }

    private func row(_ goal: Goal) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .top, spacing: 0) {
                Button { tick(goal) } label: {
                    Image(systemName: goal.done ? "checkmark.circle.fill" : "circle")
                        .font(.title)
                        .fontWeight(.light)
                        .foregroundStyle(goal.done ? Look.tint : Look.edge)
                        .frame(width: 52, height: 44)
                }
                .accessibilityLabel(goal.title)
                .accessibilityValue(goal.done ? "Done" : "Not done")
                VStack(alignment: .leading, spacing: 2) {
                    Text(goal.title).font(Look.rowTitle).accessibilityHidden(true)
                    if let note = goal.followUp?.note ?? goal.step { Text(note).font(.subheadline).foregroundStyle(Look.quietText) }
                }
                .padding(.vertical, 10)
                Spacer(minLength: 8)
                TeenTags(ids: goal.teenIds).padding(.top, 8)
            }
            if asks, goal.done {
                VStack(alignment: .leading, spacing: 10) {
                    Text("How did it go?")
                    NavigationLink(value: Place.chat(.followUp(about: "goal", id: goal.id))) { Text("Tell me how it went").mainLabel() }.mainStyle()
                }
                .padding(14)
                .background(Look.yellow, in: .rect(cornerRadius: 16))
                .padding(.leading, 16)
                .padding(.bottom, 10)
            }
        }
        .padding(.trailing, 16)
    }
}

/// Something with an edge of dashes, for what isn't there yet.
extension View {
    func dashed(_ shape: some Shape) -> some View {
        overlay { shape.stroke(Look.edge, style: StrokeStyle(lineWidth: 1.5, dash: [6, 5])) }
    }
}
