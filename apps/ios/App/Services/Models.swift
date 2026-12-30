import Foundation

// The shapes the tools answer with. They are defined in packages/core/src.

nonisolated struct Profile: Decodable, Sendable {
    var market: Market?
    var aiAgreed: Bool
    var hopes: [Hope] = []
    var hopeNote: String?
    var tone = Tone.gentle
    var startsWith = StartsWith.listening
    var questions = Questions.few

    enum Hope: String, Decodable, CaseIterable, Sendable {
        case fewerFights = "fewer_fights"
        case understand
        case talkMore = "talk_more"
        case stayCalm = "stay_calm"

        var name: String {
            switch self {
            case .fewerFights: "Fewer fights"
            case .understand: "To understand my teen better"
            case .talkMore: "To talk more"
            case .stayCalm: "To stay calm myself"
            }
        }
    }

    enum Tone: String, Decodable, CaseIterable, Sendable {
        case gentle, direct
        var name: String { self == .gentle ? "Gentle" : "Straight to the point" }
    }

    enum StartsWith: String, Decodable, CaseIterable, Sendable {
        case listening, doing
        var name: String { self == .listening ? "Listening" : "Something to do" }
    }

    enum Questions: String, Decodable, CaseIterable, Sendable {
        case few, more
        var name: String { self == .few ? "A few" : "Take your time" }
    }
}

extension Profile {
    private enum CodingKeys: String, CodingKey { case market, aiAgreed, hopes, hopeNote, tone, startsWith, questions }

    /// How Camic talks is null until they have chosen, as it is for every new account.
    nonisolated init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        market = try values.decodeIfPresent(Market.self, forKey: .market)
        aiAgreed = try values.decode(Bool.self, forKey: .aiAgreed)
        hopes = try values.decode([Hope].self, forKey: .hopes)
        hopeNote = try values.decodeIfPresent(String.self, forKey: .hopeNote)
        tone = try values.decodeIfPresent(Tone.self, forKey: .tone) ?? .gentle
        startsWith = try values.decodeIfPresent(StartsWith.self, forKey: .startsWith) ?? .listening
        questions = try values.decodeIfPresent(Questions.self, forKey: .questions) ?? .few
    }
}

nonisolated enum Market: String, Codable, CaseIterable, Sendable {
    case GB, US, SE

    /// The country the phone is set to, when it is one Camic is made for.
    static var ofThisPhone: Market? { Locale.current.region.flatMap { Market(rawValue: $0.identifier) } }

    var name: String {
        switch self {
        case .GB: "United Kingdom"
        case .US: "United States"
        case .SE: "Sweden"
        }
    }
}

nonisolated struct Chat: Decodable, Identifiable, Sendable {
    let id: String
    let title: String
    let status: Status
    let steps: [String]
    let turns: [Turn]
    let teenIds: [String]
    /// The moment this chat has picked out, which can have a chat of its own.
    var offer: Offer?
    /// Where to go once it is done. Only "goals" for now.
    var leadsTo: String?

    struct Offer: Decodable, Sendable {
        let laterId: String
        let title: String
        let whatHappened: String
    }

    enum Status: String, Decodable, Sendable { case open, done, stopped }

    struct Turn: Decodable, Identifiable, Sendable {
        let index: Int
        let step: Int
        let lines: [String]
        let choices: [String]
        /// The choices are numbers, shown in a row.
        var isScale = false
        let why: Source?
        /// What the chat has led to, shown after the first line. Usually empty.
        let soFar: [SoFar]
        let answer: String?
        var id: Int { index }
    }

    struct SoFar: Decodable, Hashable, Sendable {
        let label: String
        let text: String
    }

    struct Source: Decodable, Identifiable, Sendable {
        let id: String
        let method: String
        let comesFrom: String
        let testedOn: String
        let whatCamicChanged: String
        let reviewedByClinician: Bool
        let url: URL
    }
}

/// Who the parent writes about, as the parent describes them. Not an account.
nonisolated struct Teen: Decodable, Identifiable, Sendable {
    let id: String
    let nickname: String
    let age: Age?
    let identity: String?
    let color: Int

    enum Age: String, Decodable, CaseIterable, Sendable {
        case from13to15, from16to17, other

        var name: String {
            switch self {
            case .from13to15: "13 to 15"
            case .from16to17: "16 to 17"
            case .other: "Another age"
            }
        }
    }
}

/// How it went afterwards, in the parent's words.
nonisolated struct FollowUp: Decodable, Hashable, Sendable {
    let happened: String
    let lead: Lead
    let note: String

    enum Lead: String, Decodable, Sendable { case helped, noticed, hardest }

    var label: String {
        switch lead {
        case .helped: "What helped"
        case .noticed: "What you noticed"
        case .hardest: "The hardest part"
        }
    }
}

nonisolated struct Moment: Decodable, Identifiable, Hashable, Sendable {
    let id: String
    let title: String
    let whatHappened: String
    let firstFeeling: String?
    let otherAngle: String?
    let step: String?
    /// 0 fading, 1 quite strong, 2 very strong.
    let strength: Int?
    /// YYYY-MM-DD
    let happenedOn: String
    let teenIds: [String]
    let followUp: FollowUp?
    let chatIds: [String]
    var picture: URL?

    var day: Date? { try? Date(happenedOn, strategy: .day) }
}

extension FormatStyle where Self == Date.ISO8601FormatStyle {
    /// YYYY-MM-DD where the parent is, not in Greenwich.
    nonisolated static var day: Self { Date.ISO8601FormatStyle(timeZone: .current).year().month().day() }
    /// The date and time where the parent is, and how far that is from Greenwich.
    nonisolated static var withOffset: Self { Date.ISO8601FormatStyle(timeZone: .current).year().month().day().time(includingFractionalSeconds: false).timeZone(separator: .colon) }
}

extension ParseStrategy where Self == Date.ISO8601FormatStyle {
    nonisolated static var day: Self { Date.ISO8601FormatStyle(timeZone: .current).year().month().day() }
}

nonisolated struct Goal: Decodable, Identifiable, Sendable {
    let id: String
    let title: String
    let step: String?
    let done: Bool
    let teenIds: [String]
    let followUp: FollowUp?
}

/// Something that keeps coming back, counted from the moments by the server.
nonisolated struct Pattern: Decodable, Identifiable, Hashable, Sendable {
    let key: String
    let title: String
    let text: String
    let teenIds: [String]
    /// Newest first.
    let momentIds: [String]
    var picture: URL?
    var answer: Answer?
    var id: String { key }

    enum Answer: String, Decodable, CaseIterable, Sendable {
        case yes, partly, no

        var name: String {
            switch self {
            case .yes: "Yes"
            case .partly: "Partly"
            case .no: "No"
            }
        }

        var label: String {
            switch self {
            case .yes: "You recognised this"
            case .partly: "You partly recognised this"
            case .no: "You didn't recognise this"
            }
        }
    }
}

/// What the parent has found behind the moments, counted by the server.
nonisolated struct Underneath: Decodable, Sendable {
    let teenIds: [String]
    let count: Int
    let reasons: [Reason]

    struct Reason: Decodable, Sendable {
        let title: String
        let count: Int
    }
}

/// What has helped more than once, and the advice that follows from it.
nonisolated struct Learned: Decodable, Identifiable, Sendable {
    let key: String
    let title: String
    let text: String
    let advice: String
    let why: Chat.Source
    let teenIds: [String]
    var isGoal: Bool
    var id: String { key }
}

/// What Home shows. The server decides what matters most right now.
nonisolated struct HomeFeed: Decodable, Sendable {
    let paused: Bool
    var question: Question?
    var step: Step?
    var goals: [Goal] = []
    var moments: [Moment] = []
    var laters: [Later] = []
    var lookingFor: LookingFor?
    var patterns: [Pattern] = []
    var learned: [Learned] = []
    /// When there will be something new to ask, as an ISO date and time.
    var remindAt: String?
    var header: Header?

    var nextQuestion: Date? { remindAt.flatMap { try? Date($0, strategy: Date.ISO8601FormatStyle(includingFractionalSeconds: true)) } }

    struct Header: Decodable, Sendable {
        let title: String
        let text: String
        let picture: URL?
        /// Whether the text on the picture has to be light.
        let isDark: Bool
    }

    struct Question: Decodable, Sendable {
        let about: String
        let id: String
        let label: String
        let title: String
        let text: String?
        let action: String
        /// A second answer, which puts it off.
        let notYet: String?
        let teenIds: [String]
    }

    struct Step: Decodable, Sendable {
        let momentId: String
        let title: String
        let text: String
        let teenIds: [String]
    }

    /// Mentioned in a chat, without one of its own yet.
    struct Later: Decodable, Identifiable, Sendable {
        let id: String
        let title: String
        /// The chat that offers to go on with it.
        let chatId: String?
        let teenIds: [String]
    }

    struct LookingFor: Decodable, Sendable {
        let count: Int
        let needed: Int
        let teenIds: [String]
    }
}

nonisolated struct Help: Codable, Identifiable, Sendable {
    let kind: Kind
    let title: String
    let body: [String]
    let emergency: String
    let lines: [Line]
    let moreLines: URL?
    var id: Kind { kind }

    enum Kind: String, Codable, Sendable {
        case teenAtRisk = "teen_at_risk"
        case writerAtRisk = "writer_at_risk"
        case teenHurt = "teen_hurt"
        case writerHurt = "writer_hurt"
        case eatingDisorder = "eating_disorder"
    }

    struct Line: Codable, Identifiable, Sendable {
        let name: String
        let forWhom: String
        let phone: String
        let text: String?
        let hours: String?
        let url: URL
        var id: String { name }
    }

    /// The copy that comes with the app, so that help never waits for a connection or an account. A test keeps it the
    /// same as the server's.
    static let all: [String: [Help]] = {
        guard let url = Bundle.main.url(forResource: "help", withExtension: "json"), let data = try? Data(contentsOf: url),
            let help = try? JSONDecoder().decode([String: [Help]].self, from: data)
        else { fatalError("The app was built without its help texts.") }
        return help
    }()

    static func about(_ kind: Kind, in market: Market?) -> Help? {
        all[market?.rawValue ?? "other"]?.first { $0.kind == kind }
    }
}

/// What a tool did: ran, or found signs of danger and stopped. Then nothing was saved and only the help is to be shown.
nonisolated enum Outcome<Answer: Sendable>: Sendable {
    case ran(Answer, help: Help?)
    case stopped(Help)
}
