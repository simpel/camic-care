import SwiftUI

struct MainScreen: View {
    @Environment(Account.self) private var account
    @State private var tab = MainTab.home

    var body: some View {
        TabView(selection: $tab) {
            // Only the first time: someone who has just signed up starts in a chat.
            Tab("Home", systemImage: "house", value: MainTab.home) { TabStack(first: account.startsWithChat ? [.chat(.open(.talk))] : []) { HomeScreen(path: $0) } }
            Tab("Moments", systemImage: "rectangle.stack", value: MainTab.moments) { TabStack { _ in MomentsScreen() } }
            Tab("Patterns", systemImage: "chart.bar", value: MainTab.patterns) { TabStack { _ in PatternsScreen() } }
            Tab("Goals", systemImage: "flag", value: MainTab.goals) { TabStack { GoalsScreen(path: $0) } }
        }
        .tint(Look.text)
        .environment(\.tab, $tab)
        .onChange(of: account.reminders.timesOpened) { tab = .home }
        .onChange(of: tab, initial: true) { account.statistics.count(.opened(tab)) }
    }
}

nonisolated enum MainTab: String, Sendable { case home, moments, patterns, goals }

/// Where the rows and cards in every tab lead.
enum Place: Hashable {
    case chat(ChatSession.Start)
    case moment(Moment)
    case pattern(Pattern)
    case you, learned, hopes, voice
}

/// What every tab has: a way to settings and to help, the screens it leads to, and fresh content each time it is shown.
struct TabStack<Content: View>: View {
    @State private var path: [Place]
    private let content: (Binding<[Place]>) -> Content
    @Environment(Account.self) private var account

    /// The content gets the screens that lie over the tab, to add one from code.
    init(first: [Place] = [], @ViewBuilder content: @escaping (Binding<[Place]>) -> Content) {
        _path = State(initialValue: first)
        self.content = content
    }

    var body: some View {
        NavigationStack(path: $path) {
            content($path)
                .toolbar {
                    ToolbarItem(placement: .topBarLeading) { Button("You", systemImage: "person") { path.append(.you) } }
                    ToolbarItem(placement: .topBarTrailing) { GetHelpButton() }
                }
                .navigationDestination(for: Place.self) { place in
                    switch place {
                    // Writing takes the whole screen, and the keyboard is over the tabs anyway.
                    case .chat(let start): ChatScreen(ChatSession(account: account, start: start)).toolbarVisibility(.hidden, for: .tabBar)
                    case .moment(let moment): MomentScreen(moment: moment)
                    case .pattern(let pattern): PatternScreen(pattern: pattern)
                    case .you: YouScreen()
                    case .learned: LearnedScreen()
                    case .hopes: HopesScreen(isFirst: false) { path.removeAll { $0 == .hopes } }
                    case .voice: VoiceScreen(isFirst: false) { _ in path.removeAll { $0 == .voice } }
                    }
                }
        }
        .environment(\.isInFront, path.isEmpty)
    }
}

extension EnvironmentValues {
    /// False while another screen lies over the tab, so that it loads again when it is back.
    @Entry var isInFront = true
    /// The tab that is shown, to go to another one.
    @Entry var tab: Binding<MainTab> = .constant(.home)
}
