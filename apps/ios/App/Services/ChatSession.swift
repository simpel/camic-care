import Foundation
import MCP
import Observation

/// One guided chat, as the screen shows it. The server decides every question and its order.
@Observable
final class ChatSession {
    private(set) var chat: Chat?
    /// Signs of danger were found: the chat stops, and this is shown instead.
    private(set) var help: Help?
    /// The check for danger couldn't run fully, so the way to help has to be easy to see.
    private(set) var showHelp = false
    /// What was just written, until the server has answered.
    private(set) var sending: String?
    private(set) var problem: String?

    private let account: Account
    private let id: String?
    private var hasLoaded = false

    init(account: Account, id: String? = nil) {
        self.account = account
        self.id = id
    }

    #if DEBUG
        /// For Sample: a chat that never calls the server.
        init(account: Account, chat: Chat?, help: Help? = nil, showHelp: Bool = false) {
            self.account = account
            self.chat = chat
            self.help = help
            self.showHelp = showHelp
            id = chat?.id
            hasLoaded = true
        }
    #endif

    var isNew: Bool { id == nil && chat == nil }
    var canWrite: Bool { help == nil && sending == nil && (isNew || chat?.status == .open) }

    /// The chat to go on with, and any help the account has been stopped with.
    func load() async {
        guard !hasLoaded else { return }
        problem = nil
        do {
            help = try await account.ask("crisis_status", as: CrisisList.self).open.first?.help
            if let id { chat = try await account.ask("chats_get", ["chatId": .string(id)], as: OneChat.self).chat }
            hasLoaded = true
        } catch is CancellationError {
        } catch {
            problem = reason(error)
        }
    }

    /// True when it got there. If not, the text goes back to where it was written.
    func send(_ text: String, happenedOn day: Date) async -> Bool {
        let tool: String
        let input: [String: Value]
        if let chat {
            guard let turn = chat.turns.last else { return false }
            tool = "chats_answer"
            input = ["chatId": .string(chat.id), "index": .int(turn.index), "answer": .string(text)]
        } else {
            tool = "chats_start"
            input = ["whatHappened": .string(text), "happenedOn": .string(day.formatted(.iso8601.year().month().day()))]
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
