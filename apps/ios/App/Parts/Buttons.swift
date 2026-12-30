import SwiftUI

/// The one main button on a screen. It shows that it is working for as long as its action runs.
struct MainButton: View {
    let title: String
    let action: () async -> Void
    @State private var isWorking = false

    init(_ title: String, action: @escaping () async -> Void) {
        self.title = title
        self.action = action
    }

    var body: some View {
        Button {
            isWorking = true
            Task {
                await action()
                isWorking = false
            }
        } label: {
            Text(title)
                .opacity(isWorking ? 0 : 1)
                .overlay { if isWorking { ProgressView().tint(.white) } }
                .mainLabel()
        }
        .mainStyle()
        .allowsHitTesting(!isWorking)
        .accessibilityValue(isWorking ? "Working" : "")
    }
}

/// Always one tap away, signed in or not.
struct GetHelpButton: View {
    @State private var isOpen = false

    var body: some View {
        Button("Get help") { isOpen = true }
            .sheet(isPresented: $isOpen) { GetHelpScreen() }
    }
}

/// Leads to another screen.
struct LinkRow: View {
    let title: String
    let note: String
    var teenIds: [String] = []

    var body: some View {
        HStack(spacing: 12) {
            TeenTags(ids: teenIds)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(Look.rowTitle)
                Text(note).font(.subheadline).foregroundStyle(Look.quietText)
            }
            .multilineTextAlignment(.leading)
            Spacer()
            Image(systemName: "chevron.right").foregroundStyle(Look.edge).accessibilityHidden(true)
        }
        .foregroundStyle(Look.text)
        .frame(minHeight: 44)
        .contentShape(.rect)
    }
}

/// What the parent has said, under what it answers.
struct Labelled: View {
    let label: String
    let text: String

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label).font(.subheadline).foregroundStyle(Look.quietText)
            Text(text)
        }
        .accessibilityElement(children: .combine)
    }
}

/// Something that didn't work, next to the button that caused it.
struct Problem: View {
    let text: String?

    var body: some View {
        if let text {
            Label(text, systemImage: "exclamationmark.circle")
                .font(.subheadline)
                .foregroundStyle(Look.text)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

extension View {
    /// A screen of text on the app's background.
    func page() -> some View {
        ScrollView {
            self.padding(Look.margin).frame(maxWidth: .infinity, alignment: .leading)
        }
        .scrollBounceBehavior(.basedOnSize)
        .background(Look.background)
        .foregroundStyle(Look.text)
        .tint(Look.tint)
    }

    /// The same, with buttons that stay at the bottom.
    func page(@ViewBuilder bottom: () -> some View) -> some View {
        page().safeAreaInset(edge: .bottom, spacing: 0) {
            VStack(spacing: 12, content: bottom)
                .padding(.horizontal, Look.margin)
                .padding(.vertical, 8)
                .frame(maxWidth: .infinity)
                .background(Look.background)
                .foregroundStyle(Look.text)
        }
    }

    /// The red button. Its text needs mainLabel, since the colour of the page's text reaches it otherwise.
    func mainStyle() -> some View {
        buttonStyle(.borderedProminent).buttonBorderShape(.capsule).tint(Look.main)
    }

    func mainLabel() -> some View { modifier(MainLabel()) }

    /// A button or link that is only text.
    func linkStyle() -> some View {
        foregroundStyle(Look.tint).multilineTextAlignment(.leading).frame(minHeight: 44)
    }

    func card() -> some View {
        padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Look.card, in: .rect(cornerRadius: Look.radius))
    }
}

private struct MainLabel: ViewModifier {
    @Environment(\.isEnabled) private var isEnabled

    func body(content: Content) -> some View {
        content
            .font(.headline)
            .foregroundStyle(isEnabled ? .white : Look.quietText)
            .frame(maxWidth: .infinity, minHeight: 34)
    }
}
