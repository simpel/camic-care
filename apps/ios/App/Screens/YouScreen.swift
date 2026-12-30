import SwiftUI

struct YouScreen: View {
    @Environment(Account.self) private var account
    @State private var market: Market?
    @State private var edited: Teen?
    @State private var isAdding = false
    @State private var isDeleting = false
    @State private var problem: String?
    @Environment(\.scenePhase) private var phase

    var body: some View {
        VStack(alignment: .leading, spacing: 26) {
            Problem(text: problem)
            group("Your teens") {
                ForEach(account.teens) { teen in
                    Button { edited = teen } label: { row(teen.nickname, teen: teen) }
                    Divider().overlay(Look.line)
                }
                Button { isAdding = true } label: { row("Add a teen") }
            }
            group("Camic") {
                NavigationLink(value: Place.voice) { row("How Camic talks with you") }
                Divider().overlay(Look.line)
                NavigationLink(value: Place.hopes) { row("What you'd like help with") }
                Divider().overlay(Look.line)
                NavigationLink(value: Place.learned) { row("What I've learned about you") }
            }
            group("Reminders", note: "One when Camic has a question for you, and no more until you've opened the app. It never says who or what it's about.") {
                RemindersChoice(reminders: account.reminders)
            }
            group("Privacy") {
                NavigationLink { PrivacyScreen(agreed: account.profile?.aiAgreed ?? false) } label: { row("Who reads what you write") }
                Divider().overlay(Look.line)
                NavigationLink { DownloadScreen() } label: { row("Download what you've written") }
            }
            StatisticsChoice(statistics: account.statistics)
            group("Country", note: "Decides which numbers you see under Get help.") {
                Picker("Country", selection: $market) {
                    if market == nil { Text("Choose").tag(Market?.none) }
                    ForEach(Market.allCases, id: \.self) { Text($0.name).tag(Market?.some($0)) }
                }
                .labelsHidden()
                .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
                .padding(.leading, -12)
            }
            group(nil, note: "Deleting removes your chats, moments and goals, and who they are about, for good.") {
                Button { Task { await account.signOut() } } label: { row("Sign out", leads: false) }
                Divider().overlay(Look.line)
                Button("Delete account", role: .destructive) { isDeleting = true }
                    .foregroundStyle(.red)
                    .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
            }
            #if DEBUG
                DevPeopleButton()
            #endif
        }
        .page(PageHeader(title: "You", color: Look.yellow, object: "mug"))
        .toolbar { GetHelpButton() }
        .sheet(isPresented: $isAdding) { TeenSheet(teen: nil) }
        .sheet(item: $edited) { TeenSheet(teen: $0) }
        .confirmationDialog("Delete your account?", isPresented: $isDeleting, titleVisibility: .visible) {
            Button("Delete everything", role: .destructive) { save { try await account.deleteAccount() } }
        } message: {
            Text("Your chats, moments and goals are deleted for good. This can't be undone.")
        }
        // They may have been in the phone's settings.
        .task(id: phase) { await account.reminders.check() }
        .onAppear { market = account.profile?.market }
        .onChange(of: market) { _, new in if let new, new != account.profile?.market { save { try await account.choose(new) } } }
    }

    private func group(_ title: String?, note: String? = nil, @ViewBuilder content: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            if let title { Text(title).font(.subheadline.weight(.semibold)).foregroundStyle(Look.quietText).padding(.horizontal, 16).accessibilityAddTraits(.isHeader) }
            VStack(spacing: 0, content: content).padding(.horizontal, 16).background(Look.card, in: .rect(cornerRadius: Look.radius))
            if let note { Text(note).font(.footnote).foregroundStyle(Look.quietText).padding(.horizontal, 16) }
        }
    }

    private func row(_ title: String, teen: Teen? = nil, leads: Bool = true) -> some View {
        HStack(spacing: 12) {
            if let teen { TeenMark(teen: teen) }
            Text(title).multilineTextAlignment(.leading)
            Spacer(minLength: 8)
            if let teen { Text(teen.more).font(.subheadline).foregroundStyle(Look.quietText) }
            if leads { Chevron() }
        }
        .foregroundStyle(Look.text)
        .frame(minHeight: 48)
        .contentShape(.rect)
    }

    private func save(_ change: @escaping () async throws -> Void) {
        problem = nil
        Task {
            do { try await change() } catch {
                problem = reason(error)
                market = account.profile?.market
            }
        }
    }
}

private struct RemindersChoice: View {
    @Bindable var reminders: Reminders
    @Environment(\.openURL) private var openURL

    var body: some View {
        Toggle("Remind me", isOn: Binding(get: { reminders.isOn == true && !reminders.isBlocked }, set: { on in Task { await reminders.choose(on) } }))
            .frame(minHeight: 48)
        if reminders.isOn == true {
            Divider().overlay(Look.line)
            if reminders.isBlocked {
                Button {
                    if let url = URL(string: UIApplication.openNotificationSettingsURLString) { openURL(url) }
                } label: {
                    LinkRow(title: "Allow notifications", note: "They are off for Camic Care in this phone's settings")
                }
                .padding(.vertical, 8)
            } else {
                DatePicker("Time", selection: $reminders.time, displayedComponents: .hourAndMinute).frame(minHeight: 48)
            }
        }
    }
}

struct PrivacyScreen: View {
    @State var agreed: Bool
    @State private var problem: String?
    @Environment(Account.self) private var account

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            part("Your teen", "Can't see anything you write here.")
            part("Camic", "Keeps what you write until you delete your account, so that you can come back to it.")
            part("OpenAI", "Gets what you write when this is on, to answer you and to look for signs of danger. We leave out your email and what you call your teens.")
            AIChoice(agreed: $agreed)
            Problem(text: problem)
        }
        .page(PageHeader(title: "Who reads what you write", color: Look.yellow, object: "book"))
        .toolbar { GetHelpButton() }
        .onChange(of: agreed) { _, new in
            guard new != account.profile?.aiAgreed else { return }
            problem = nil
            Task {
                do { try await account.agree(new) } catch {
                    problem = reason(error)
                    agreed = !new
                }
            }
        }
    }

    private func part(_ title: String, _ text: String) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(title).font(Look.subtitle).accessibilityAddTraits(.isHeader)
            Text(text).foregroundStyle(Look.quietText)
        }
    }
}

/// Everything they have written, as a text file to keep somewhere else.
struct DownloadScreen: View {
    @Environment(Account.self) private var account
    @State private var file: URL?
    @State private var problem: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("You get your chats, moments and goals as one text file. Think about where you keep it: anyone who opens it can read everything.")
            Problem(text: problem)
        }
        .page(PageHeader(title: "Download what you've written", color: Look.yellow, object: "book")) {
            if let file {
                ShareLink(item: file) { Text("Save the file").mainLabel() }.mainStyle()
            } else {
                MainButton("Make the file", action: make)
            }
        }
        .toolbar { GetHelpButton() }
        .onDisappear { if let file { try? FileManager.default.removeItem(at: file) } }
    }

    private func make() async {
        problem = nil
        do {
            let text = try await account.ask("profile_download", as: Written.self).text
            let new = URL.temporaryDirectory.appending(path: "Camic Care.txt")
            try Data(text.utf8).write(to: new, options: [.atomic, .completeFileProtection])
            file = new
        } catch {
            problem = reason(error)
        }
    }

    nonisolated private struct Written: Decodable, Sendable { let text: String }
}
