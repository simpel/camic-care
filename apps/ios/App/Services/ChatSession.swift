import Foundation
import MCP
import Observation

/// One guided chat, as the screen shows it. The server decides every question and its order.
@Observable
final class ChatSession {
    /// How a chat begins: with what is on their mind, a goal or the last weeks, where it was, or by asking how something went.
    enum Start: Hashable {
        case open(Kind, laterId: String? = nil)
        case goOn(id: String)
        case followUp(about: String, id: String)
    }

    enum Kind: String, Hashable { case talk, newGoal, lookBack }

    private(set) var chat: Chat?
    /// Signs of danger were found: the chat stops, and this is shown instead.
    private(set) var help: Help?
    /// The check for danger couldn't run fully, so the way to help has to be easy to see.
    private(set) var showHelp = false
    /// What was just written, until the server has answered.
    private(set) var sending: String?
    private(set) var problem: String?

    private let account: Account
    private let start: Start
    private var hasLoaded = false

    init(account: Account, start: Start) {
        self.account = account
        self.start = start
    }

    #if DEBUG
        /// For Sample: a chat that never calls the server.
        init(account: Account, chat: Chat?, help: Help? = nil, showHelp: Bool = false) {
            self.account = account
            self.chat = chat
            self.help = help
            self.showHelp = showHelp
            start = .goOn(id: chat?.id ?? "")
            hasLoaded = true
        }
    #endif

    var canWrite: Bool { help == nil && sending == nil && chat?.status == .open }

    /// The chat to go on with, and any help the account has been stopped with.
    func load() async {
        guard !hasLoaded else { return }
        problem = nil
        do {
            help = try await account.ask("crisis_status", as: CrisisList.self).open.first?.help
            switch start {
            // A crisis that is open answers a new chat with help, which is shown already.
            case .open(let kind, let laterId):
                if help == nil {
                    var input: [String: Value] = ["kind": .string(kind.rawValue)]
                    if let laterId { input["laterId"] = .string(laterId) }
                    chat = try await account.ask("chats_open", input, as: Reply.self).chat
                }
            case .goOn(let id): chat = try await account.ask("chats_get", ["chatId": .string(id)], as: OneChat.self).chat
            case .followUp(let about, let id):
                if help == nil { chat = try await account.ask("chats_follow_up", ["about": .string(about), "id": .string(id)], as: Reply.self).chat }
            }
            hasLoaded = true
            countIfNew()
        } catch is CancellationError {
        } catch {
            problem = reason(error)
        }
    }

    /// True when it got there. If not, the text goes back to where it was written.
    func send(_ text: String) async -> Bool {
        guard let chat, let turn = chat.turns.last else { return false }
        sending = text
        defer { sending = nil }
        return await use("chats_answer", ["chatId": .string(chat.id), "index": .int(turn.index), "answer": .string(text)])
    }

    /// Gives the moment this chat has picked out a chat of its own, and goes there.
    func take(_ offer: Chat.Offer, happenedOn day: Date, about teens: Set<String>) async {
        _ = await use(
            "chats_start",
            [
                "whatHappened": .string(offer.whatHappened), "title": .string(offer.title), "laterId": .string(offer.laterId),
                "happenedOn": .string(day.formatted(.day)), "teenIds": .array(teens.map(Value.string)),
            ])
    }

    private func use(_ tool: String, _ input: [String: Value]) async -> Bool {
        problem = nil
        do {
            let outcome: Outcome<Reply> = try await account.call(tool, input)
            switch outcome {
            case .ran(let reply, _):
                let before = chat
                chat = reply.chat
                if reply.chat.id != before?.id { countIfNew() }
                if reply.chat.status == .done, before?.status == .open {
                    account.statistics.count(.chatFinished)
                    // It can have led to a step to ask about, and they may close the app from here.
                    Task { _ = try? await account.home() }
                }
                showHelp = reply.showHelp
            case .stopped(let found):
                help = found
            }
            return true
        } catch {
            problem = reason(error)
            return false
        }
    }

    /// A follow-up can be one they left open.
    private func countIfNew() {
        if let chat, chat.status == .open, chat.turns.allSatisfy({ $0.answer == nil }) { account.statistics.count(.chatStarted) }
    }

    /// Only the parent decides that they are ready to go on. The chat that was stopped stays stopped.
    func goOn() async {
        do {
            for crisis in try await account.ask("crisis_status", as: CrisisList.self).open {
                _ = try await account.ask("crisis_close", ["id": .string(crisis.id)], as: Closed.self)
            }
            help = nil
        } catch {
            problem = reason(error)
        }
    }
}

nonisolated private struct OneChat: Decodable, Sendable { let chat: Chat }
nonisolated private struct Reply: Decodable, Sendable { let chat: Chat; let showHelp: Bool }
nonisolated private struct Closed: Decodable, Sendable { let closed: Bool }
nonisolated private struct Crisis: Decodable, Sendable { let id: String; let help: Help }
nonisolated private struct CrisisList: Decodable, Sendable { let open: [Crisis] }
