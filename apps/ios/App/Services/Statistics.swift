import Foundation
import Observation

/// Counts how the app is used, in Umami, the same place as the website. Only after a yes, and only what is listed in `Event`.
@Observable
final class Statistics {
    /// Everything that is ever counted. Never add what someone wrote, who or what it is about, or anything about getting help.
    nonisolated enum Event {
        case opened(MainTab)
        case chatStarted, chatFinished
    }

    /// Kept on this phone only, and forgotten when they sign out.
    var isOn = UserDefaults.standard.bool(forKey: "countsUse") {
        didSet {
            UserDefaults.standard.set(isOn, forKey: "countsUse")
            visit = nil
        }
    }

    /// Ties what happens in one sitting together, and nothing else.
    @ObservationIgnored private var visit: (id: UUID, last: Date)?

    func count(_ event: Event) {
        guard isOn else { return }
        let now = Date.now
        let id = if let visit, now.timeIntervalSince(visit.last) < 30 * 60 { visit.id } else { UUID() }
        visit = (id, now)
        guard Self.sends else { return }
        let request = Self.request(event, visit: id)
        Task { _ = try? await Self.session.data(for: request) }
    }

    /// Trying the app out while building it isn't use.
    #if DEBUG
        private static let sends = false
    #else
        private static let sends = true
    #endif

    private static let session = URLSession(configuration: .ephemeral)

    private static func request(_ event: Event, visit: UUID) -> URLRequest {
        let system = ProcessInfo.processInfo.operatingSystemVersion
        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0"
        var request = URLRequest(url: URL(string: "https://stats.joelsanden.se/api/send")!)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        // Umami throws away what doesn't look like a phone.
        request.setValue(
            "Mozilla/5.0 (iPhone; CPU iPhone OS \(system.majorVersion)_\(system.minorVersion) like Mac OS X) CamicCare/\(version)",
            forHTTPHeaderField: "User-Agent")
        request.httpBody = try? JSONEncoder().encode(Sent(payload: Payload(event, visit: visit)))
        return request
    }
}

nonisolated private struct Sent: Encodable { let type = "event"; let payload: Payload }

nonisolated private struct Payload: Encodable {
    let website = "a1e631cb-8ecf-4105-8a05-9e6ee2d6e220"
    /// Tells the app from the website.
    let hostname = "ios-app"
    /// Umami would otherwise look up the city from the address the phone calls from.
    let ip = "127.0.0.1"
    let id: String
    let url: String
    let name: String?

    init(_ event: Statistics.Event, visit: UUID) {
        id = visit.uuidString
        (url, name) =
            switch event {
            case .opened(let tab): ("/\(tab.rawValue)", nil)
            case .chatStarted: ("/chat", "chat-started")
            case .chatFinished: ("/chat", "chat-finished")
            }
    }
}
