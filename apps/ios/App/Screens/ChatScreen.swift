import SwiftUI

struct ChatScreen: View {
    @State private var session: ChatSession
    @State private var draft = ""
    @Environment(Account.self) private var account
    @State private var source: Chat.Source?
    @Environment(\.dismiss) private var dismiss
    @Environment(\.tab) private var tab

    init(_ session: ChatSession) {
        _session = State(initialValue: session)
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 14) {
                if let help = session.help {
                    stopped(help)
                } else {
                    ChatLog(chat: session.chat, sending: session.sending, explain: { source = $0 }, answer: send)
                    if let chat = session.chat, chat.status == .done { next(after: chat) }
                }
                Problem(text: session.problem)
            }
            .padding(Look.margin)
        }
        // Help is read from its top, a chat from its last question. A short chat starts at the top too.
        .defaultScrollAnchor(session.help == nil ? .bottom : .top)
        .defaultScrollAnchor(.top, for: .alignment)
        .scrollDismissesKeyboard(.interactively)
        .scrollEdgeEffectStyle(.hard, for: .top)
        .safeAreaInset(edge: .bottom, spacing: 0) { bottom }
        .background(Look.background)
        .foregroundStyle(Look.text)
        .tint(Look.text)
        .navigationTitle(session.chat?.title ?? "")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if let chat = session.chat, account.teens.count > 1, !chat.teenIds.isEmpty {
                ToolbarItem(placement: .principal) {
                    VStack(spacing: 2) {
                        Text(chat.title).font(.headline).lineLimit(1)
                        Text(account.teens.filter { chat.teenIds.contains($0.id) }.map(\.nickname).formatted()).font(.caption).foregroundStyle(Look.quietText)
                    }
                    .accessibilityElement(children: .combine)
                    .accessibilityAddTraits(.isHeader)
                }
            }
            ToolbarItem { GetHelpButton() }
        }
        .sheet(item: $source) { SourceSheet(source: $0) }
        .task { await session.load() }
    }

    /// Where a chat that is over leads.
    @ViewBuilder private func next(after chat: Chat) -> some View {
        if let offer = chat.offer {
            OfferCard(offer: offer, teenIds: chat.teenIds) { await session.take(offer, happenedOn: $0, about: $1) }
        } else if chat.leadsTo == "goals" {
            SoftButton("See your goals") {
                dismiss()
                tab.wrappedValue = .goals
            }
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
        .linkStyle()
    }

    @ViewBuilder private var bottom: some View {
        if session.help == nil {
            VStack(spacing: 12) {
                if let chat = session.chat, chat.status == .open, chat.steps.count > 1 {
                    let now = (chat.turns.last?.step ?? 0) + 1
                    ProgressView(value: Double(now), total: Double(chat.steps.count))
                        .padding(.horizontal, Look.margin)
                        .accessibilityLabel("Step \(now) of \(chat.steps.count): \(chat.steps[now - 1])")
                        .accessibilityValue("")
                }
                VStack(spacing: 6) {
                    if session.showHelp {
                        Text("Camic can miss signs of danger. If you're worried about anyone's safety, use Get help.").font(.footnote).multilineTextAlignment(.center)
                    }
                    if let turn = session.chat?.turns.last, session.chat?.status == .open, !turn.isScale {
                        Composer(draft: $draft, prompt: turn.choices.isEmpty ? "Your answer" : "Or write your own answer", canSend: session.canWrite) { send(draft) }
                    }
                    Text("Camic is an AI and can be wrong. Your teen can't see this chat.")
                        .font(.footnote)
                        .foregroundStyle(Look.quietText)
                        .multilineTextAlignment(.center)
                }
                .padding(.horizontal, 16)
            }
            .padding(.vertical, 8)
            .frame(maxWidth: .infinity)
            .background(Look.background)
        }
    }

    private func send(_ text: String) {
        let text = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard session.canWrite, !text.isEmpty else { return }
        let written = draft
        draft = ""
        Task { if await !session.send(text) { draft = written } }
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
                    .foregroundStyle(Look.background)
                    .frame(width: 36, height: 36)
                    .background(Look.text, in: .circle)
                    .frame(width: 48, height: 48)
            }
            .accessibilityLabel("Send")
            .disabled(!canSend || draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
        }
        .background(Look.card, in: .rect(cornerRadius: 24))
        .overlay { RoundedRectangle(cornerRadius: 24).stroke(Look.edge) }
    }
}
