import MCP
import SwiftUI

/// Every situation the parent has talked through, with where they got to.
struct MomentsScreen: View {
    @Environment(Account.self) private var account
    @Environment(\.isInFront) private var isInFront
    @State private var moments: [Moment] = []
    @State private var only: String?
    @State private var hasMore = false
    @State private var hasLoaded = false
    @State private var problem: String?

    var body: some View {
        MomentsContent(moments: moments, only: $only, hasLoaded: hasLoaded, problem: problem, more: hasMore ? { await load(more: true) } : nil)
            .task(id: Wanted(isInFront: isInFront, only: only)) { if isInFront { await load(more: false) } }
            .refreshable { await load(more: false) }
    }

    private struct Wanted: Equatable { let isInFront: Bool; let only: String? }

    private func load(more: Bool) async {
        let page = 50
        var input: [String: Value] = ["limit": .int(page)]
        if let only { input["teenId"] = .string(only) }
        if more, let last = moments.last { input["before"] = .string(last.id) }
        do {
            let new = try await account.moments(input)
            moments = more ? moments + new : new
            hasMore = new.count == page
            hasLoaded = true
            problem = nil
        } catch is CancellationError {
        } catch {
            problem = reason(error)
        }
    }
}

nonisolated private struct MomentList: Decodable, Sendable { let moments: [Moment] }

extension Account {
    /// Newest first.
    func moments(_ input: [String: Value]) async throws -> [Moment] {
        try await ask("moments_list", input, as: MomentList.self).moments
    }
}

struct MomentsContent: View {
    let moments: [Moment]
    @Binding var only: String?
    let hasLoaded: Bool
    let problem: String?
    let more: (() async -> Void)?

    var body: some View {
        VStack(alignment: .leading, spacing: 24) {
            TeenFilter(only: $only)
            Problem(text: problem)
            if !moments.isEmpty {
                if !untold.isEmpty { Part(title: "How did these go?") { Carousel(items: untold) { ask($0) } } }
                ForEach(weeks) { week in
                    VStack(alignment: .leading, spacing: 8) {
                        Text(week.name).font(.subheadline.weight(.semibold)).foregroundStyle(Look.quietText).padding(.horizontal, 16).accessibilityAddTraits(.isHeader)
                        MomentRows(moments: week.moments) { $0.followUp?.happened ?? $0.otherAngle ?? "" }
                    }
                }
                if let more { Button("Show older") { Task { await more() } }.linkStyle() }
            } else if hasLoaded {
                Text("Nothing here yet. When something happens, tell me about it.").foregroundStyle(Look.quietText)
                NavigationLink(value: Place.chat(.open(.talk))) { Text("Tell me about a moment").softLabel() }
            } else if problem == nil {
                ProgressView().frame(maxWidth: .infinity)
            }
        }
        .page(PageHeader(title: "Moments", text: "Every situation you've talked through, with the angle you landed on.", color: Look.blue, object: "bag"))
    }

    private func ask(_ moment: Moment) -> some View {
        AskCard(label: moment.shortDay, title: moment.title, text: moment.step, teenIds: moment.teenIds, picture: moment.picture) {
            NavigationLink(value: Place.chat(.followUp(about: "moment", id: moment.id))) { Text("Tell me how it went").mainLabel() }.mainStyle()
        }
    }

    /// The latest steps we haven't heard about, once there has been time to try them.
    private var untold: [Moment] {
        let days = 3.0 * 24 * 60 * 60
        return Array(moments.filter { $0.step != nil && $0.followUp == nil && ($0.day ?? .now).timeIntervalSinceNow < -days }.prefix(3))
    }

    private struct Week: Identifiable {
        let id: Date
        let name: String
        var moments: [Moment]
    }

    private var weeks: [Week] {
        var weeks: [Week] = []
        for moment in moments {
            guard let day = moment.day, let start = Calendar.current.dateInterval(of: .weekOfYear, for: day)?.start else { continue }
            if weeks.last?.id == start { weeks[weeks.count - 1].moments.append(moment) } else { weeks.append(Week(id: start, name: start.weekName, moments: [moment])) }
        }
        return weeks
    }
}

/// Moments in one card, each leading to the whole of it.
struct MomentRows: View {
    let moments: [Moment]
    var title: (Moment) -> String = { $0.title }
    let note: (Moment) -> String

    var body: some View {
        VStack(spacing: 0) {
            ForEach(moments) { moment in
                NavigationLink(value: Place.moment(moment)) {
                    LinkRow(title: title(moment), note: note(moment), teenIds: moment.teenIds, picture: moment.picture).padding(.vertical, 10)
                }
                if moment.id != moments.last?.id { Divider().overlay(Look.line) }
            }
        }
        .padding(.horizontal, 16)
        .background(Look.card, in: .rect(cornerRadius: Look.radius))
    }
}

extension Date {
    /// For the first day of a week.
    var weekName: String {
        let calendar = Calendar.current
        if calendar.isDate(self, equalTo: .now, toGranularity: .weekOfYear) { return "This week" }
        if let last = calendar.date(byAdding: .weekOfYear, value: -1, to: .now), calendar.isDate(self, equalTo: last, toGranularity: .weekOfYear) { return "Last week" }
        return "Week of \(formatted(.dateTime.day().month(.wide)))"
    }
}

extension Moment {
    var shortDay: String { day?.formatted(.dateTime.day().month(.wide)) ?? "" }
}

struct MomentScreen: View {
    let moment: Moment

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            VStack(alignment: .leading, spacing: 14) {
                Labelled(label: "What happened", text: moment.whatHappened)
                if let text = moment.firstFeeling { Labelled(label: "First it felt like", text: text) }
                if let text = moment.otherAngle { Labelled(label: "It could also be", text: text, isBold: true) }
                if let text = moment.step { Labelled(label: "Your step", text: text) }
            }
            .card()
            if let followUp = moment.followUp {
                VStack(alignment: .leading, spacing: 14) {
                    Labelled(label: "Since we talked", text: followUp.happened)
                    Labelled(label: followUp.label, text: followUp.note)
                }
                .card()
            }
            NavigationLink(value: Place.chat(.followUp(about: "moment", id: moment.id))) { Text("Tell me how it's been since").softLabel() }
            if let chat = moment.chatIds.first { NavigationLink(value: Place.chat(.goOn(id: chat))) { Text("Read the chat").softLabel() } }
        }
        .page(PageHeader(title: moment.title, text: moment.day?.formatted(.dateTime.weekday(.wide).day().month(.wide)), color: Look.blue, picture: moment.picture, teenIds: moment.teenIds))
        .toolbar { GetHelpButton() }
    }
}
