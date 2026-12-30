import Foundation
import MCP
import Observation

/// One guided chat, as the screen shows it. The server decides every question and its order.
@Observable
final class ChatSession {
    /// How a chat begins: with a new moment, where it was, or by asking how something went.
    enum Start: Hashable {
        case newMoment
        case goOn(id: String)
        case followUp(about: String, id: String)
    }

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
            start = chat.map { .goOn(id: $0.id) } ?? .newMoment
            hasLoaded = true
        }
    #endif

    var isNew: Bool { start == .newMoment && chat == nil }
    var canWrite: Bool { help == nil && sending == nil && (isNew || chat?.status == .open) }

    /// The chat to go on with, and any help the account has been stopped with.
    func load() async {
        guard !hasLoaded else { return }
        problem = nil
        do {
            help = try await account.ask("crisis_status", as: CrisisList.self).open.first?.help
            switch start {
            case .newMoment: break
            case .goOn(let id): chat = try await account.ask("chats_get", ["chatId": .string(id)], as: OneChat.self).chat
            // A crisis that is open answers this with help, which is shown already.
            case .followUp(let about, let id):
                if help == nil { chat = try await account.ask("chats_follow_up", ["about": .string(about), "id": .string(id)], as: Reply.self).chat }
            }
            hasLoaded = true
        } catch is CancellationError {
        } catch {
            problem = reason(error)
        }
    }

    /// True when it got there. If not, the text goes back to where it was written.
    func send(_ text: String, happenedOn day: Date, about teens: Set<String>) async -> Bool {
        let tool: String
        let input: [String: Value]
        if let chat {
            guard let turn = chat.turns.last else { return false }
            tool = "chats_answer"
            input = ["chatId": .string(chat.id), "index": .int(turn.index), "answer": .string(text)]
        } else {
            tool = "chats_start"
            input = ["whatHappened": .string(text), "happenedOn": .string(day.formatted(.day)), "teenIds": .array(teens.map(Value.string))]
        }
        problem = nil
        sending = text
        defer { sending = nil }
        do {
            let outcome: Outcome<Reply> = try await account.call(tool, input)
            switch outcome {
            case .ran(let reply, _):
                chat = reply.chat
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
