import SwiftUI

/// What matters most right now, and a way to start.
struct HomeScreen: View {
    @Environment(Account.self) private var account
    @Environment(\.isInFront) private var isInFront
    @State private var feed: HomeFeed?
    @State private var problem: String?

    var body: some View {
        HomeContent(feed: feed, problem: problem)
            .task(id: isInFront) { if isInFront { await load() } }
            .refreshable { await load() }
    }

    private func load() async {
        do {
            feed = try await account.ask("home_get", as: HomeFeed.self)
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
    @State private var barHeight: CGFloat = 0

    var body: some View {
        VStack(alignment: .leading, spacing: 22) {
            if let header = feed?.header {
                HomeHeader(header: header, barHeight: barHeight)
                    .padding(.horizontal, -Look.margin)
                    .padding(.top, -Look.margin)
            }
            Text("What's on your mind?").font(Look.bigTitle).accessibilityAddTraits(.isHeader)
            if feed?.paused == true {
                NavigationLink(value: Place.chat(.newMoment)) { LinkRow(title: "Your chats are paused", note: "See the help, and go on when you're ready").card() }
            } else {
                Text("Think of one moment with your teen that stayed with you. It takes about five minutes.")
                NavigationLink(value: Place.chat(.newMoment)) {
                    Text("Talk about a moment").mainLabel()
                }
                .mainStyle()
            }
            Problem(text: problem)
            if let feed {
                ForEach(feed.cards) { FeedCard(card: $0) }
            } else if problem == nil {
                ProgressView().frame(maxWidth: .infinity)
            }
        }
        .page()
        .onGeometryChange(for: CGFloat.self) { $0.safeAreaInsets.top } action: { barHeight = $0 }
    }
}

private struct FeedCard: View {
    let card: HomeFeed.Card

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(card.label).font(.subheadline).foregroundStyle(Look.quietText)
                Spacer()
                TeenTags(ids: card.teenIds)
            }
            Text(card.title).font(Look.subtitle)
            if let text = card.text { Text(text) }
            if let action = card.action, let place {
                NavigationLink(value: place) {
                    Text(action).font(.headline).frame(minHeight: 30)
                }
                .buttonStyle(.bordered)
                .buttonBorderShape(.capsule)
                .padding(.top, 4)
            }
        }
        .card()
    }

    /// Nil for a kind of card that this version of the app doesn't know.
    private var place: Place? {
        switch card.about {
        case "chat": .chat(.goOn(id: card.id))
        case "moment", "goal": .chat(.followUp(about: card.about, id: card.id))
        case "pattern": .patterns
        default: nil
        }
    }
}
