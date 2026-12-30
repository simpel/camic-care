import Foundation
import Observation
import UserNotifications

/// One notification for when Camic next has something to ask, planned on this phone. Off until the parent says yes.
@Observable
final class Reminders {
    /// Shown on the lock screen, where anyone can read it. Never add who or what it is about.
    private static let words = "I have a question for you. It takes about two minutes."
    private static let id = "question"

    /// Nil until they have answered. Kept on this phone only, and forgotten when they sign out.
    private(set) var isOn = UserDefaults.standard.object(forKey: "reminds") as? Bool
    /// They want reminders, but the phone's settings don't let us show any.
    private(set) var isBlocked = false
    /// Goes up each time they open the app from a reminder.
    private(set) var timesOpened = 0
    private var minutes = UserDefaults.standard.object(forKey: "remindsAt") as? Int ?? 20 * 60

    @ObservationIgnored private var nextQuestion: Date?
    @ObservationIgnored private var taps: Taps?

    init() {
        let taps = Taps { [weak self] in self?.timesOpened += 1 }
        self.taps = taps
        // Has to be in place before the app has started, or the tap that started it is lost.
        UNUserNotificationCenter.current().delegate = taps
    }

    /// The time of day. Only its hour and minute count.
    var time: Date {
        get { Calendar.current.date(bySettingHour: minutes / 60, minute: minutes % 60, second: 0, of: .now) ?? .now }
        set {
            let parts = Calendar.current.dateComponents([.hour, .minute], from: newValue)
            minutes = (parts.hour ?? 0) * 60 + (parts.minute ?? 0)
            UserDefaults.standard.set(minutes, forKey: "remindsAt")
            plan(for: nextQuestion)
        }
    }

    /// The phone asks for its own permission the first time.
    func choose(_ on: Bool) async {
        if on { isBlocked = !((try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])) ?? false) }
        isOn = on
        UserDefaults.standard.set(on, forKey: "reminds")
        plan(for: nextQuestion)
    }

    /// They can change it in the phone's settings at any time.
    func check() async {
        guard isOn == true else { return }
        isBlocked = await UNUserNotificationCenter.current().notificationSettings().authorizationStatus == .denied
    }

    /// Replaces what was planned. The reminder comes at their time of day, once the question is there.
    func plan(for question: Date?) {
        nextQuestion = question
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [Self.id])
        center.removeDeliveredNotifications(withIdentifiers: [Self.id])
        let calendar = Calendar.current
        let timeOfDay = DateComponents(hour: minutes / 60, minute: minutes % 60)
        guard isOn == true, let question, let date = calendar.nextDate(after: question, matching: timeOfDay, matchingPolicy: .nextTime) else { return }
        let content = UNMutableNotificationContent()
        content.body = Self.words
        content.sound = .default
        let trigger = UNCalendarNotificationTrigger(dateMatching: calendar.dateComponents([.year, .month, .day, .hour, .minute], from: date), repeats: false)
        center.add(UNNotificationRequest(identifier: Self.id, content: content, trigger: trigger))
    }

    func forget() {
        isOn = nil
        isBlocked = false
        minutes = 20 * 60
        UserDefaults.standard.removeObject(forKey: "reminds")
        UserDefaults.standard.removeObject(forKey: "remindsAt")
        plan(for: nil)
    }
}

/// Not on the main actor, since the phone doesn't promise to call it there.
nonisolated private final class Taps: NSObject, UNUserNotificationCenterDelegate {
    private let opened: @MainActor @Sendable () -> Void

    init(opened: @escaping @MainActor @Sendable () -> Void) {
        self.opened = opened
        super.init()
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler completionHandler: @escaping () -> Void) {
        Task { @MainActor [opened] in opened() }
        completionHandler()
    }
}
