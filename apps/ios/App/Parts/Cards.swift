import SwiftUI

/// A part of a screen, under a heading.
struct Part<Content: View>: View {
    let title: String
    var teenIds: [String] = []
    @ViewBuilder let content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                Text(title).font(Look.subtitle).accessibilityAddTraits(.isHeader)
                TeenTags(ids: teenIds)
            }
            content
        }
    }
}

/// Rows under each other, with a line between them.
struct Rows<Item: Identifiable, Row: View>: View {
    let items: [Item]
    @ViewBuilder let row: (Item) -> Row

    var body: some View {
        VStack(spacing: 0) {
            ForEach(items) { item in
                row(item).padding(.vertical, 12)
                if item.id != items.last?.id { Divider().overlay(Look.line) }
            }
        }
    }
}

/// What has helped, and the advice that follows from it.
struct LearnedCard: View {
    let learned: Learned
    let makeGoal: () async -> Void
    @State private var source: Chat.Source?
    @Environment(\.tab) private var tab

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .top, spacing: 8) {
                Text(learned.advice).font(Look.rowTitle)
                Spacer(minLength: 0)
                TeenTags(ids: learned.teenIds)
            }
            Text("\(learned.title). \(learned.text)").foregroundStyle(Look.quietText)
            Button("Where this comes from") { source = learned.why }.linkStyle()
            if learned.isGoal {
                SoftButton("See your goal") { tab.wrappedValue = .goals }
            } else {
                SoftButton("Make this a goal", action: makeGoal)
            }
        }
        .sheet(item: $source) { SourceSheet(source: $0, title: "Where this comes from") }
    }
}

/// The parent's goals, to tick off, with a way to add one.
struct GoalList: View {
    let goals: [Goal]
    let tick: (Goal) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Rows(items: goals) { row($0) }
            NavigationLink(value: Place.chat(.open(.newGoal))) { Text("Add a goal").softLabel() }
        }
    }

    private func row(_ goal: Goal) -> some View {
        HStack(alignment: .top, spacing: 8) {
            Button { tick(goal) } label: {
                Image(systemName: goal.done ? "checkmark.circle.fill" : "circle")
                    .font(.title2)
                    .fontWeight(.light)
                    .foregroundStyle(goal.done ? Look.text : Look.edge)
                    .frame(width: 44, height: 44, alignment: .leading)
            }
            .accessibilityLabel(goal.title)
            .accessibilityValue(goal.done ? "Done" : "Not done")
            VStack(alignment: .leading, spacing: 2) {
                Text(goal.title).font(Look.rowTitle).accessibilityHidden(true)
                if let note = goal.followUp?.note ?? goal.step { Text(note).font(.subheadline).foregroundStyle(Look.quietText) }
                if goal.done { NavigationLink(value: Place.chat(.followUp(about: "goal", id: goal.id))) { Text("Tell me how it went").linkStyle() } }
            }
            .padding(.top, 10)
            Spacer(minLength: 8)
            TeenTags(ids: goal.teenIds).padding(.top, 8)
        }
    }
}
