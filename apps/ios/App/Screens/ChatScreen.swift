import SwiftUI

struct ChatScreen: View {
    @State private var session: ChatSession
    @State private var draft = ""
    @State private var day = Date.now
    @State private var about: Set<String> = []
    @Environment(Account.self) private var account
    @State private var source: Chat.Source?
    @State private var isShowingSteps = false
    @Environment(\.dismiss) private var dismiss

    init(_ session: ChatSession) {
        _session = State(initialValue: session)
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 14) {
                if let help = session.help {
                    stopped(help)
                } else {
                    ChatLog(chat: session.chat, isNew: session.isNew, sending: session.sending, explain: { source = $0 }, answer: send)
                }
                Problem(text: session.problem)
            }
            .padding(Look.margin)
        }
        // Help is read from its top; a chat is read from its last question.
        .defaultScrollAnchor(session.help == nil && !session.isNew ? .bottom : .top)
        .scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .top, spacing: 0) {
            if session.help == nil, let chat = session.chat, chat.status == .open, chat.steps.count > 1 {
                StepsBar(chat: chat) { isShowingSteps = true }
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) { bottom }
        .background(Look.background)
        .foregroundStyle(Look.text)
        .tint(Look.tint)
        .navigationTitle(session.chat?.title ?? "")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if account.teens.count > 1, let chat = session.chat, !chat.teenIds.isEmpty { ToolbarItem { TeenTags(ids: chat.teenIds) }.sharedBackgroundVisibility(.hidden) }
            ToolbarItem { GetHelpButton() }
        }
        .sheet(item: $source) { SourceSheet(source: $0) }
        .sheet(isPresented: $isShowingSteps) { if let chat = session.chat { StepsSheet(chat: chat) } }
        .task {
            if let only = account.teens.first, account.teens.count == 1 { about = [only.id] }
            await session.load()
        }
    }

    @ViewBuilder private func stopped(_ help: Help) -> some View {
        HelpText(help: help)
        Text("These words are fixed and not written by AI. This chat stays paused.")
            .font(.footnote)
            .foregroundStyle(Look.quietText)
        Button("I've seen this, let me use chats again") {
            Task {
                await session.goOn()
                if session.help == nil { dismiss() }
            }
        }
        .frame(minHeight: 44)
    }

    @ViewBuilder private var bottom: some View {
        if session.help == nil {
            VStack(spacing: 6) {
                if session.isNew {
                    if account.teens.count > 1 { TeenChoice(chosen: $about) }
                    DatePicker("When was it?", selection: $day, in: ...Date.now, displayedComponents: .date).padding(.horizontal, 6)
                }
                if session.showHelp {
                    Text("Camic can miss signs of danger. If you're worried about anyone's safety, use Get help.").font(.footnote).multilineTextAlignment(.center)
                }
                if session.isNew || session.chat?.status == .open {
                    Composer(draft: $draft, prompt: prompt, canSend: session.canWrite) { send(draft) }
                }
                Text("Camic is an AI and can be wrong. Your teen can't see this chat.")
                    .font(.footnote)
                    .foregroundStyle(Look.quietText)
                    .multilineTextAlignment(.center)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 8)
            .frame(maxWidth: .infinity)
            .background(Look.background)
        }
    }

    private var prompt: String {
        if session.isNew { return "What happened?" }
        return session.chat?.turns.last?.choices.isEmpty == false ? "Or write your own answer" : "Your answer"
    }

    private func send(_ text: String) {
        let text = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard session.canWrite, !text.isEmpty else { return }
        let written = draft
        draft = ""
        Task { if await !session.send(text, happenedOn: day, about: about) { draft = written } }
    }
}

private struct Composer: View {
    @Binding var draft: String
    let prompt: String
    let canSend: Bool
    let send: () -> Void

    var body: some View {
        HStack(alignment: .bottom, spacing: 0) {
            TextField(prompt, text: $draft, axis: .vertical)
                .lineLimit(1...6)
                .padding(.vertical, 12)
                .padding(.leading, 18)
                .onChange(of: draft) { _, new in if new.count > 2000 { draft = String(new.prefix(2000)) } }
            Button(action: send) {
                Image(systemName: "arrow.up")
                    .font(.headline)
                    .foregroundStyle(.white)
                    .frame(width: 36, height: 36)
                    .background(Look.main, in: .circle)
                    .frame(width: 48, height: 48)
            }
            .accessibilityLabel("Send")
            .disabled(!canSend || draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
        }
        .background(Look.card, in: .rect(cornerRadius: 24))
        .overlay { RoundedRectangle(cornerRadius: 24).stroke(Look.edge) }
    }
}
