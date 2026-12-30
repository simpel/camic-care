import SwiftUI

@main
struct CamicCareApp: App {
    @State private var account = Account()

    var body: some Scene {
        WindowGroup {
            #if DEBUG
                if let sample = Sample.named(in: ProcessInfo.processInfo.arguments) { sample } else { Root() }
            #else
                Root()
            #endif
        }
        .environment(account)
    }
}

/// Decides between signing in, the questions before the first chat, and the app itself.
private struct Root: View {
    @Environment(Account.self) private var account

    var body: some View {
        Group {
            switch account.state {
            case .loading: LoadingScreen()
            case .signedOut: WelcomeScreen()
            case .signedIn(let profile):
                if account.hasSeenBefore { MainScreen() } else { BeforeScreen(agreed: profile.aiAgreed) }
            }
        }
        .task { await account.load() }
    }
}

private struct LoadingScreen: View {
    @Environment(Account.self) private var account

    var body: some View {
        VStack(spacing: 20) {
            if let problem = account.problem {
                Text(problem).multilineTextAlignment(.center)
                MainButton("Try again") { await account.load() }
                GetHelpButton()
            } else {
                ProgressView().accessibilityLabel("Loading")
            }
        }
        .padding(Look.margin)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Look.background)
    }
}
