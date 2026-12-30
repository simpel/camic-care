import MCP
import SwiftUI

/// What matters most right now, and a way to start talking.
struct HomeScreen: View {
    @Binding var path: [Place]
    @Environment(Account.self) private var account
    @Environment(\.isInFront) private var isInFront
    @Environment(\.scenePhase) private var phase
    @State private var feed: HomeFeed?
    @State private var problem: String?

    var body: some View {
        HomeContent(
            feed: feed, problem: problem,
            tick: { goal in
                try await account.tick(goal)
                // Ticking one off leads straight to how it went.
                if !goal.done { path.append(.chat(.followUp(about: "goal", id: goal.id))) }
            },
            notYet: { _ = try await account.ask("moments_ask_later", ["momentId": .string($0)], as: Done.self) },
            makeGoal: { try await account.makeGoal(of: $0) },
            reload: load
        )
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
    let tick: (Goal) async throws -> Void
    let notYet: (String) async throws -> Void
    let makeGoal: (Learned) async throws -> Void
    let reload: () async -> Void
    @State private var failure: String?
    @Environment(Account.self) private var account
    @State private var barHeight: CGFloat = 0

    var body: some View {
        VStack(alignment: .leading, spacing: 32) {
            Problem(text: failure ?? problem)
            if let feed {
                if feed.paused {
                    NavigationLink(value: Place.chat(.open(.talk))) { LinkRow(title: "Your chats are paused", note: "See the help, and go on when you're ready").card() }
                } else {
                    sections(feed)
                }
            } else if problem == nil {
                ProgressView().frame(maxWidth: .infinity)
            }
        }
        .page(top)
        .onGeometryChange(for: CGFloat.self) { $0.safeAreaInsets.top } action: { barHeight = $0 }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            NavigationLink(value: Place.chat(.open(.talk))) { StartLabel() }
                .padding(.horizontal, Look.margin)
                .padding(.vertical, 8)
        }
    }

    @ViewBuilder private var top: some View {
        if let header = feed?.header {
            HomeHeader(header: header, barHeight: barHeight)
        } else {
            PageHeader(title: "Hi", text: "I'm here when something comes up.", color: Look.yellow, object: feed?.paused == true ? nil : "mug")
        }
    }

    @ViewBuilder private func sections(_ feed: HomeFeed) -> some View {
        if let question = feed.question { ask(question) }
        // Not twice, when it is what the header is about.
        if let step = feed.step, step.title != feed.header?.text {
            Part(title: "Your step this week") { CardText(title: step.title, text: step.text, teenIds: step.teenIds).card() }
        }
        if feed.nextQuestion != nil, account.reminders.isOn == nil { ReminderOffer(reminders: account.reminders) }
        if feed.isNew {
            VStack(alignment: .leading, spacing: 14) {
                CardText(title: "Start with one moment", text: "Think of one time with your teen that stayed with you. It takes about five minutes.")
                NavigationLink(value: Place.chat(.open(.talk))) { Text("Tell me about it").softLabel() }
            }
            .card()
        }
        Part(title: "Your goals", all: feed.goals.isEmpty ? nil : .goals) {
            // The question at the top asks about one that was ticked off.
            GoalList(goals: feed.goals, asks: false) { goal in Task { await run { try await tick(goal) } } }
        }
        if !feed.moments.isEmpty || !feed.laters.isEmpty {
            Part(title: "Your moments", all: .moments) { Carousel(items: feed.told) { told($0) } }
        }
        if let lookingFor = feed.lookingFor { Part(title: "Patterns I'm looking for") { LookingForCard(lookingFor: lookingFor) } }
        if !feed.patterns.isEmpty { Part(title: "Patterns I've noticed", all: .patterns) { Carousel(items: feed.patterns) { PatternCard(pattern: $0) } } }
        if !feed.learned.isEmpty {
            Part(title: "What I've learned about you", place: .learned) {
                Carousel(items: feed.learned) { learned in LearnedCard(learned: learned) { await run { try await makeGoal(learned) } } }
            }
        }
    }

    private func ask(_ question: HomeFeed.Question) -> some View {
        AskCard(label: question.label, title: question.title, text: question.text, teenIds: question.teenIds) {
            if let place = question.place { NavigationLink(value: place) { Text(question.action).mainLabel() }.mainStyle() }
            if let words = question.notYet { SoftButton(words, color: Look.card) { await run { try await notYet(question.id) } } }
        }
    }

    @ViewBuilder private func told(_ told: HomeFeed.Told) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            switch told {
            case .moment(let moment):
                CardText(label: "Where you got to", title: moment.title, text: moment.otherAngle ?? moment.whatHappened, teenIds: moment.teenIds, picture: moment.picture).lineLimit(4)
                Spacer(minLength: 0)
                NavigationLink(value: Place.moment(moment)) { Text("Look at it again").softLabel() }
            case .later(let later):
                CardText(label: "You also mentioned", title: later.title, text: "It's saved. Pick it up when you want to.", teenIds: later.teenIds)
                Spacer(minLength: 0)
                NavigationLink(value: later.place) { Text("Tell me about it").softLabel() }
            }
        }
        .card(fills: true)
    }

    /// Does something, and shows what it led to.
    private func run(_ change: () async throws -> Void) async {
        do {
            try await change()
            failure = nil
            await reload()
        } catch {
            failure = reason(error)
        }
    }
}

/// Asked once there is something to be reminded of, and only until they have answered.
private struct ReminderOffer: View {
    let reminders: Reminders

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            CardText(title: "Shall I remind you?", text: "You get one notification when I have a question for you, such as how your step went. It never says who or what it's about.")
            SoftButton("Remind me") { await reminders.choose(true) }
            Button("No thanks") { Task { await reminders.choose(false) } }.linkStyle().frame(maxWidth: .infinity)
        }
        .card()
    }
}

/// The way into a new chat, always at hand.
private struct StartLabel: View {
    var body: some View {
        HStack {
            Text("What's on your mind?").font(Look.rowTitle).foregroundStyle(.white)
            Spacer()
            Image(systemName: "bubble.left").foregroundStyle(Look.text).frame(width: 44, height: 44).background(Look.card, in: .circle).accessibilityHidden(true)
        }
        .padding(.leading, 24)
        .padding(6)
        .background(Look.tint, in: .capsule)
        .shadow(color: Look.text.opacity(0.2), radius: 8, y: 3)
    }
}

/// How far it is to a first pattern, so that it is clear what more moments lead to.
private struct LookingForCard: View {
    let lookingFor: HomeFeed.LookingFor
    @Environment(Account.self) private var account

    var body: some View {
        let left = lookingFor.needed - lookingFor.count
        let teen = account.teens.first { lookingFor.teenIds.contains($0.id) }?.nickname
        VStack(spacing: 0) {
            VStack(alignment: .leading, spacing: 14) {
                HStack(spacing: 16) {
                    ForEach(0..<lookingFor.needed, id: \.self) { slot in
                        let shape = RoundedRectangle(cornerRadius: 18)
                        if slot < lookingFor.count {
                            shape.fill(Look.card).overlay { Image(systemName: "checkmark").font(.title2).foregroundStyle(Look.tint) }
                        } else {
                            Color.clear.dashed(shape)
                        }
                    }
                }
                .frame(height: 76)
                .accessibilityHidden(true)
                CardText(
                    title: lookingFor.count == 1 ? "One moment so far" : "\(lookingFor.count) moments so far",
                    text: "After \(left == 1 ? "one" : "\(left)") more\(teen.map { " about \($0)" } ?? ""), I can look for what they have in common.", teenIds: lookingFor.teenIds
                )
            }
            .padding(16)
            .background(Look.blue)
            NavigationLink(value: Place.chat(.open(.talk))) { Text("Tell me about another moment").softLabel() }.padding(16)
        }
        .background(Look.card)
        .clipShape(.rect(cornerRadius: Look.radius))
    }
}

extension HomeFeed {
    fileprivate var isNew: Bool { question == nil && moments.isEmpty && laters.isEmpty && patterns.isEmpty }

    /// What they have talked about, and what they only mentioned.
    fileprivate var told: [Told] { moments.map(Told.moment) + laters.map(Told.later) }

    fileprivate enum Told: Identifiable {
        case moment(Moment)
        case later(Later)

        var id: String {
            switch self {
            case .moment(let moment): moment.id
            case .later(let later): later.id
            }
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
