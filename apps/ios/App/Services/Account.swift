import Foundation
import MCP
import Observation

/// Who is signed in, and the tools they can use.
@Observable
final class Account {
    enum State {
        case loading, signedOut
        case signedIn(Profile)
    }

    private(set) var state = State.loading
    /// Why loading didn't work.
    private(set) var problem: String?
    /// They have been through "Before we start" on this phone.
    private(set) var hasSeenBefore = UserDefaults.standard.bool(forKey: "hasSeenBefore")
    /// They have just said that they want to start talking, so the first thing they see is a chat.
    private(set) var startsWithChat = false

    private(set) var teens: [Teen] = []

    let statistics = Statistics()
    let reminders = Reminders()
    @ObservationIgnored let api: API
    @ObservationIgnored private var tools: Tools?

    init() {
        guard let address = Bundle.main.object(forInfoDictionaryKey: "APIURL") as? String, let url = URL(string: address) else {
            fatalError("The app was built without the address of its server.")
        }
        api = API(url: url)
        // The keychain outlives the app. Someone who deleted it expects to be signed out.
        if !UserDefaults.standard.bool(forKey: "hasRun") {
            Keychain.session = nil
            UserDefaults.standard.set(true, forKey: "hasRun")
        }
    }

    #if DEBUG
        /// For Sample.
        convenience init(teens: [Teen]) {
            self.init()
            self.teens = teens
        }

        /// Signs out, and in again as one of the made-up people.
        func become(_ person: DevPerson) async throws {
            let session = try await api.devSignIn(as: person)
            await signOut()
            Keychain.session = session
            if !person.isNew { finishBefore(startChat: false) }
            await load()
        }
    #endif

    var profile: Profile? {
        if case .signedIn(let profile) = state { profile } else { nil }
    }

    /// Decides the help lines: what they chose, or else what the phone is set to.
    var market: Market? {
        profile?.market ?? .ofThisPhone
    }

    func load() async {
        problem = nil
        guard let session = Keychain.session else { return state = .signedOut }
        tools = Tools(api: api, session: session)
        do {
            var profile = try await ask("profile_get", as: Profile.self)
            if profile.market == nil, let market = Market.ofThisPhone {
                profile = try await ask("profile_update", ["market": .string(market.rawValue)], as: Profile.self)
            }
            try await loadTeens()
            state = .signedIn(profile)
        } catch {
            problem = reason(error)
        }
    }

    func signIn(email: String, code: String) async throws {
        Keychain.session = try await api.signIn(email: email, code: code)
        await load()
    }

    func signOut() async {
        if let session = Keychain.session { try? await api.signOut(session) }
        await forget()
    }

    func deleteAccount() async throws {
        if let session = Keychain.session { try await api.deleteAccount(session) }
        await forget()
    }

    func finishBefore(startChat: Bool) {
        startsWithChat = startChat
        UserDefaults.standard.set(true, forKey: "hasSeenBefore")
        hasSeenBefore = true
    }

    func choose(_ market: Market) async throws {
        try await update(["market": .string(market.rawValue)])
    }

    func agree(_ agreed: Bool) async throws {
        try await update(["aiAgreed": .bool(agreed)])
    }

    /// Saves how Camic talks with them. What comes back is help that has to be shown.
    func prefer(_ input: [String: Value]) async throws -> Help? {
        let outcome: Outcome<Profile> = try await call("profile_update", input)
        switch outcome {
        case .ran(let profile, let help):
            state = .signedIn(profile)
            return help
        case .stopped(let help): return help
        }
    }

    /// What Home shows, which also decides when the next reminder comes.
    func home() async throws -> HomeFeed {
        let feed = try await ask("home_get", ["localTime": .string(Date.now.formatted(.withOffset))], as: HomeFeed.self)
        await reminders.check()
        reminders.plan(for: feed.nextQuestion)
        return feed
    }

    /// Ticks a goal off, or takes that back.
    func tick(_ goal: Goal) async throws {
        _ = try await ask("goals_tick", ["goalId": .string(goal.id), "done": .bool(!goal.done)], as: Done.self)
    }

    func makeGoal(of learned: Learned) async throws {
        _ = try await ask("goals_create", ["title": .string(learned.advice), "teenIds": .array(learned.teenIds.map(Value.string))], as: Done.self)
    }

    func loadTeens() async throws {
        teens = try await ask("teens_list", as: TeenList.self).teens
    }

    func remove(_ teen: Teen) async throws {
        _ = try await ask("teens_remove", ["teenId": .string(teen.id)], as: Removed.self)
        try await loadTeens()
    }

    /// Saves something the parent has written. What comes back is help that has to be shown.
    func save(_ tool: String, _ input: [String: Value]) async throws -> Saved {
        let outcome: Outcome<Done> = try await call(tool, input)
        switch outcome {
        case .ran(_, let help): return Saved(isSaved: true, help: help)
        case .stopped(let help): return Saved(isSaved: false, help: help)
        }
    }

    struct Saved { let isSaved: Bool; let help: Help? }

    /// Uses a tool. Chats need the full outcome, since help can come instead of an answer.
    func call<Answer: Decodable & Sendable>(_ tool: String, _ input: [String: Value] = [:]) async throws -> Outcome<Answer> {
        guard let tools else { throw API.Problem.notSignedIn }
        do {
            let outcome: Outcome<Answer> = try await tools.call(tool, input)
            // Nobody is reminded of a small step while there is something serious going on.
            if case .stopped = outcome { reminders.plan(for: nil) }
            return outcome
        } catch API.Problem.notSignedIn {
            await forget()
            throw API.Problem.notSignedIn
        }
    }

    /// For tools that take nothing written by the parent, and so never answer with help.
    func ask<Answer: Decodable & Sendable>(_ tool: String, _ input: [String: Value] = [:], as _: Answer.Type) async throws -> Answer {
        let outcome: Outcome<Answer> = try await call(tool, input)
        guard case .ran(let answer, _) = outcome else { throw API.Problem.failed }
        return answer
    }

    private func update(_ input: [String: Value]) async throws {
        state = .signedIn(try await ask("profile_update", input, as: Profile.self))
    }

    private func forget() async {
        Keychain.session = nil
        UserDefaults.standard.removeObject(forKey: "hasSeenBefore")
        hasSeenBefore = false
        startsWithChat = false
        statistics.isOn = false
        reminders.forget()
        teens = []
        state = .signedOut
        await tools?.disconnect()
        tools = nil
    }
}

nonisolated private struct TeenList: Decodable, Sendable { let teens: [Teen] }
nonisolated private struct Removed: Decodable, Sendable { let removed: Bool }
/// For tools whose answer is loaded again anyway.
nonisolated struct Done: Decodable, Sendable {}

/// What to tell the parent when something didn't work.
func reason(_ error: Error) -> String {
    switch error {
    case let refused as Tools.Refused: refused.reason
    case API.Problem.notSignedIn: "You've been signed out. Sign in again to go on."
    case API.Problem.wrongCode: "That code didn't work. Check it, or ask for a new one."
    case API.Problem.tooMany: "That was a lot of tries. Wait a minute, and try again."
    case is URLError: "There's no connection right now. Try again in a moment."
    default: "Something went wrong with us. Try again in a moment."
    }
}
