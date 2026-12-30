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
            let new = try await account.ask("moments_list", input, as: MomentList.self).moments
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

struct MomentsContent: View {
    let moments: [Moment]
    @Binding var only: String?
    let hasLoaded: Bool
    let problem: String?
    let more: (() async -> Void)?

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text("Moments").font(Look.bigTitle).accessibilityAddTraits(.isHeader)
            TeenFilter(only: $only)
            Problem(text: problem)
            if !moments.isEmpty {
                LazyVStack(spacing: 0) {
                    ForEach(moments) { moment in
                        NavigationLink(value: Place.moment(moment)) {
                            LinkRow(title: moment.title, note: moment.followUp?.happened ?? moment.otherAngle ?? moment.day?.formatted(date: .abbreviated, time: .omitted) ?? "", teenIds: moment.teenIds)
                                .padding(.vertical, 8)
                        }
                        if moment.id != moments.last?.id { Divider().overlay(Look.line) }
                    }
                }
                .card()
                if let more { Button("Show older") { Task { await more() } }.frame(minHeight: 44) }
            } else if hasLoaded {
                Text("Nothing here yet. When something happens, tell me about it.").foregroundStyle(Look.quietText)
                NavigationLink("Talk about a moment", value: Place.chat(.newMoment)).font(.headline).frame(minHeight: 44)
            } else if problem == nil {
                ProgressView().frame(maxWidth: .infinity)
            }
        }
        .page()
    }
}

struct MomentScreen: View {
    let moment: Moment

    var body: some View {
        VStack(alignment: .leading, spacing: 22) {
            VStack(alignment: .leading, spacing: 6) {
                Text(moment.title).font(Look.title).accessibilityAddTraits(.isHeader)
                HStack {
                    if let day = moment.day { Text(day, format: .dateTime.weekday(.wide).day().month(.wide)).foregroundStyle(Look.quietText) }
                    Spacer()
                    TeenTags(ids: moment.teenIds)
                }
            }
            VStack(alignment: .leading, spacing: 14) {
                Labelled(label: "What happened", text: moment.whatHappened)
                if let text = moment.firstFeeling { Labelled(label: "First it felt like", text: text) }
                if let text = moment.otherAngle { Labelled(label: "It could also be", text: text) }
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
            VStack(alignment: .leading, spacing: 4) {
                NavigationLink("Tell me how it's been since", value: Place.chat(.followUp(about: "moment", id: moment.id))).frame(minHeight: 44)
                if let chat = moment.chatIds.first { NavigationLink("Read the chat", value: Place.chat(.goOn(id: chat))).frame(minHeight: 44) }
            }
            .font(.headline)
        }
        .page()
        .toolbar { GetHelpButton() }
    }
}
