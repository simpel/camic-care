import SwiftUI

struct MainScreen: View {
    var body: some View {
        TabView {
            Tab("Home", systemImage: "house") { TabStack { _ in HomeScreen() } }
            Tab("Moments", systemImage: "book.closed") { TabStack { _ in MomentsScreen() } }
            Tab("Patterns", systemImage: "repeat") { TabStack { _ in PatternsScreen() } }
            Tab("Goals", systemImage: "flag") { TabStack { path in GoalsScreen(path: path) } }
        }
        .tint(Look.tint)
    }
}

/// Where the rows and cards in every tab lead.
enum Place: Hashable {
    case chat(ChatSession.Start)
    case moment(Moment)
    case patterns
}

/// What every tab has: a way to settings and to help, the screens it leads to, and fresh content each time it is shown.
struct TabStack<Content: View>: View {
    /// Gets the screens that lie over the tab, to add one from code.
    @ViewBuilder let content: (Binding<[Place]>) -> Content
    @Environment(Account.self) private var account
    @State private var path: [Place] = []
    @State private var isShowingYou = false

    var body: some View {
        NavigationStack(path: $path) {
            content($path)
                .toolbar {
                    ToolbarItem(placement: .topBarLeading) { Button("You", systemImage: "person.crop.circle") { isShowingYou = true } }
                    ToolbarItem(placement: .topBarTrailing) { GetHelpButton() }
                }
                .navigationDestination(for: Place.self) { place in
                    switch place {
                    // Writing takes the whole screen, and the keyboard is over the tabs anyway.
                    case .chat(let start): ChatScreen(ChatSession(account: account, start: start)).toolbarVisibility(.hidden, for: .tabBar)
                    case .moment(let moment): MomentScreen(moment: moment)
                    case .patterns: PatternsScreen().toolbar { GetHelpButton() }
                    }
                }
        }
        .sheet(isPresented: $isShowingYou) { YouScreen() }
        .environment(\.isInFront, path.isEmpty && !isShowingYou)
    }
}

extension EnvironmentValues {
    /// False while another screen lies over the tab, so that it loads again when it is back.
    @Entry var isInFront = true
}
