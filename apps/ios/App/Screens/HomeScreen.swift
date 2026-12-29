import MCP
import SwiftUI

/// Start a chat, or go back to one.
struct HomeScreen: View {
    @Environment(Account.self) private var account
    @State private var chats: [Chat.Summary] = []
    @State private var crises: [Crisis] = []
    @State private var hasLoaded = false
    @State private var problem: String?
    @State private var path: [Place] = []
    @State private var isShowingYou = false

    enum Place: Hashable {
        case newChat
        case chat(id: String)
    }

    var body: some View {
        NavigationStack(path: $path) {
            HomeContent(chats: chats, isPaused: !crises.isEmpty, hasLoaded: hasLoaded, problem: problem)
                .toolbar {
                    ToolbarItem(placement: .topBarLeading) { Button("You", systemImage: "person.crop.circle") { isShowingYou = true } }
                    ToolbarItem(placement: .topBarTrailing) { GetHelpButton() }
                }
                .navigationDestination(for: Place.self) { place in
                    switch place {
                    case .newChat: ChatScreen(ChatSession(account: account))
                    case .chat(let id): ChatScreen(ChatSession(account: account, id: id))
                    }
                }
        }
        .sheet(isPresented: $isShowingYou) { YouScreen() }
        // Loads when the app opens, and each time a chat is left.
        .task(id: path.isEmpty) { if path.isEmpty { await load() } }
        .refreshable { await load() }
    }

    private func load() async {
        do {
            chats = try await account.ask("chats_list", as: ChatList.self).chats
            crises = try await account.ask("crisis_status", as: CrisisList.self).open
            hasLoaded = true
            problem = nil
        } catch is CancellationError {
        } catch {
            problem = reason(error)
        }
    }
}

nonisolated struct ChatList: Decodable, Sendable { let chats: [Chat.Summary] }
nonisolated struct Crisis: Decodable, Identifiable, Sendable { let id: String; let help: Help }
nonisolated struct CrisisList: Decodable, Sendable { let open: [Crisis] }

struct HomeContent: View {
    let chats: [Chat.Summary]
    let isPaused: Bool
    let hasLoaded: Bool
    let problem: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 22) {
            Text("What's on your mind?").font(Look.bigTitle).accessibilityAddTraits(.isHeader)
            if isPaused {
                NavigationLink(value: HomeScreen.Place.newChat) { row("Your chats are paused", "See the help, and go on when you're ready") }.card()
            } else {
                Text("Think of one moment with your teen that stayed with you. It takes about five minutes.")
                NavigationLink(value: HomeScreen.Place.newChat) {
                    Text("Talk about a moment").font(.headline).frame(maxWidth: .infinity, minHeight: 34)
                }
                .buttonStyle(.borderedProminent)
                .buttonBorderShape(.capsule)
                .tint(Look.main)
            }
            Problem(text: problem)
            if !chats.isEmpty {
                VStack(alignment: .leading, spacing: 8) {
                    Text("Your chats").font(Look.subtitle).accessibilityAddTraits(.isHeader)
                    VStack(spacing: 0) {
                        ForEach(chats) { chat in
                            NavigationLink(value: HomeScreen.Place.chat(id: chat.id)) { row(chat.title, chat.status.note).padding(.vertical, 8) }
                            if chat.id != chats.last?.id { Divider().overlay(Look.line) }
                        }
                    }
                    .card()
                }
            } else if !hasLoaded && problem == nil {
                ProgressView().frame(maxWidth: .infinity)
            }
        }
        .page()
    }

    private func row(_ title: String, _ note: String) -> some View {
        HStack {
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(Look.rowTitle)
                Text(note).font(.subheadline).foregroundStyle(Look.quietText)
            }
            .multilineTextAlignment(.leading)
            Spacer()
            Image(systemName: "chevron.right").foregroundStyle(Look.edge).accessibilityHidden(true)
        }
        .foregroundStyle(Look.text)
        .frame(minHeight: 44)
        .contentShape(.rect)
    }
}

extension Chat.Status {
    fileprivate var note: String {
        switch self {
        case .open: "Go on where you were"
        case .done: "Finished"
        case .stopped: "Paused"
        }
    }
}
