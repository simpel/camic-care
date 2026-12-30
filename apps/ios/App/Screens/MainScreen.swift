import SwiftUI

struct MainScreen: View {
    var body: some View {
        TabView {
            Tab("Home", systemImage: "house") { TabStack { HomeScreen() } }
            Tab("Moments", systemImage: "book.closed") { TabStack { MomentsScreen() } }
            Tab("Goals", systemImage: "flag") { TabStack { GoalsScreen() } }
        }
        .tint(Look.tint)
    }
}

/// Where the rows and cards in every tab lead.
enum Place: Hashable {
    case chat(ChatSession.Start)
    case moment(Moment)
}

/// What every tab has: a way to settings and to help, the screens it leads to, and fresh content each time it is shown.
struct TabStack<Content: View>: View {
    @ViewBuilder let content: Content
    @Environment(Account.self) private var account
    @State private var path: [Place] = []
    @State private var isShowingYou = false

    var body: some View {
        NavigationStack(path: $path) {
            content
                .toolbar {
                    ToolbarItem(placement: .topBarLeading) { Button("You", systemImage: "person.crop.circle") { isShowingYou = true } }
                    ToolbarItem(placement: .topBarTrailing) { GetHelpButton() }
                }
                .navigationDestination(for: Place.self) { place in
                    switch place {
                    // Writing takes the whole screen, and the keyboard is over the tabs anyway.
                    case .chat(let start): ChatScreen(ChatSession(account: account, start: start)).toolbarVisibility(.hidden, for: .tabBar)
                    case .moment(let moment): MomentScreen(moment: moment)
                    }
                }
        }
        .sheet(isPresented: $isShowingYou) { YouScreen() }
        .environment(\.open, { path.append($0) })
        .environment(\.isInFront, path.isEmpty && !isShowingYou)
    }
}

extension EnvironmentValues {
    /// Goes to another screen from code, such as after a goal is ticked off.
    @Entry var open: @MainActor (Place) -> Void = { _ in }
    /// False while another screen lies over the tab, so that it loads again when it is back.
    @Entry var isInFront = true
}
