import MCP
import SwiftUI

/// The one thing that matters most right now, and a way to start talking.
struct HomeScreen: View {
    @Binding var path: [Place]
    @Environment(Account.self) private var account
    @Environment(\.isInFront) private var isInFront
    @Environment(\.scenePhase) private var phase
    @State private var feed: HomeFeed?
    @State private var problem: String?

    var body: some View {
        HomeContent(feed: feed, problem: problem, notYet: { _ = try await account.ask("moments_ask_later", ["momentId": .string($0)], as: Done.self) }, reload: load)
            // Also when they come back to the app, which can be days later and from a reminder.
            .task(id: isInFront && phase != .background) { if isInFront, phase != .background { await load() } }
            .onChange(of: account.reminders.timesOpened) { path = [] }
            .refreshable { await load() }
    }

    private func load() async {
        do {
            feed = try await account.home()
            problem = nil
        } catch is CancellationError {
        } catch {
            problem = reason(error)
        }
    }
}

struct HomeContent: View {
    let feed: HomeFeed?
    let problem: String?
    let notYet: (String) async throws -> Void
    let reload: () async -> Void
    @State private var failure: String?
    @Environment(Account.self) private var account

    var body: some View {
        VStack(alignment: .leading, spacing: 40) {
            Problem(text: failure ?? problem)
            if let feed {
                now(feed)
                if !feed.laters.isEmpty {
                    Part(title: "Saved for later") {
                        Rows(items: feed.laters) { later in NavigationLink(value: later.place) { LinkRow(title: later.title, teenIds: later.teenIds) } }
                    }
                }
            } else if problem == nil {
                ProgressView().frame(maxWidth: .infinity)
            }
        }
        .page {
            if feed?.paused != true {
                NavigationLink(value: Place.chat(.open(.talk))) {
                    // One main button on a screen, and a question has its own.
                    if feed?.question?.place == nil { Text("What's on your mind?").mainLabel() } else { Text("Talk about something else").softLabel() }
                }
                .buttonStyle(.plain)
            }
        }
    }

    @ViewBuilder private func now(_ feed: HomeFeed) -> some View {
        if feed.paused {
            NavigationLink(value: Place.chat(.open(.talk))) { LinkRow(title: "Your chats are paused", note: "See the help, and go on when you're ready") }
        } else if let question = feed.question {
            VStack(alignment: .leading, spacing: 24) {
                Focus(title: question.title, text: question.text, about: question.label, teenIds: question.teenIds)
                VStack(spacing: 12) {
                    if let place = question.place { NavigationLink(value: place) { Text(question.action).mainLabel() }.buttonStyle(.plain) }
                    if let words = question.notYet { Button(words) { Task { await putOff(question.id) } }.linkStyle() }
                }
            }
        } else {
            if let step = feed.step {
                Focus(title: step.title, text: step.text, teenIds: step.teenIds)
            } else {
                VStack(alignment: .leading, spacing: 32) {
                    Symbol().frame(height: 220).frame(maxWidth: .infinity)
                    Focus(title: "I'm here when something happens")
                }
            }
            if feed.nextQuestion != nil, account.reminders.isOn == nil { ReminderOffer(reminders: account.reminders) }
        }
    }

    private func putOff(_ id: String) async {
        do {
            try await notYet(id)
            failure = nil
            await reload()
        } catch {
            failure = reason(error)
        }
    }
}

/// What Home is about right now, in large words.
private struct Focus: View {
    let title: String
    var text: String?
    var about: String?
    var teenIds: [String] = []

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(title).font(Look.title).accessibilityAddTraits(.isHeader)
            if let text { Text(text) }
            HStack(spacing: 8) {
                TeenTags(ids: teenIds)
                if let about { Text(about).foregroundStyle(Look.quietText) }
            }
        }
    }
}

/// Asked once there is something to be reminded of, and only until they have answered.
private struct ReminderOffer: View {
    let reminders: Reminders

    var body: some View {
        Part(title: "Shall I remind you?") {
            Text("You get one notification when I have a question for you. It never says who or what it's about.").foregroundStyle(Look.quietText)
            HStack(spacing: 24) {
                Button("Remind me") { Task { await reminders.choose(true) } }
                Button("No thanks") { Task { await reminders.choose(false) } }
            }
            .linkStyle()
        }
    }
}

extension HomeFeed.Later {
    fileprivate var place: Place {
        if let chatId { .chat(.goOn(id: chatId)) } else { .chat(.open(.talk, laterId: id)) }
    }
}

extension HomeFeed.Question {
    /// Nil for a kind of question that this version of the app doesn't know.
    fileprivate var place: Place? {
        switch about {
        case "chat": .chat(.goOn(id: id))
        case "moment", "goal": .chat(.followUp(about: about, id: id))
        case "look_back": .chat(.open(.lookBack))
        default: nil
        }
    }
}
