import Foundation

// The shapes the tools answer with. They are defined in packages/core/src.

nonisolated struct Profile: Decodable, Sendable {
    var market: Market?
    var aiAgreed: Bool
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
    let soFar: SoFar

    enum Status: String, Decodable, Sendable { case open, done, stopped }

    struct Turn: Decodable, Identifiable, Sendable {
        let index: Int
        let step: Int
        let lines: [String]
        let choices: [String]
        let why: Source?
        let answer: String?
        var id: Int { index }
    }

    struct SoFar: Decodable, Sendable {
        let firstFeeling: String?
        let otherAngle: String?
        let step: String?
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

    struct Summary: Decodable, Identifiable, Sendable {
        let id: String
        let title: String
        let status: Status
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
