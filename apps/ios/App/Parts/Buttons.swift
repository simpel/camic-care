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
                .overlay { if isWorking { ProgressView().tint(Look.background) } }
                .mainLabel()
        }
        .buttonStyle(.plain)
        .allowsHitTesting(!isWorking)
        .accessibilityValue(isWorking ? "Working" : "")
    }
}

/// Every other button. It shows that it is working for as long as its action runs.
struct SoftButton: View {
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
            Text(title).softLabel().opacity(isWorking ? 0.5 : 1)
        }
        .disabled(isWorking)
    }
}

/// Always one tap away, signed in or not.
struct GetHelpButton: View {
    @State private var isOpen = false

    var body: some View {
        Button("Get help") { isOpen = true }
            .tint(Look.text)
            .sheet(isPresented: $isOpen) { GetHelpScreen() }
    }
}

/// Leads to another screen.
struct LinkRow: View {
    let title: String
    var note: String?
    var teenIds: [String] = []

    var body: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(Look.rowTitle)
                if let note, !note.isEmpty { Text(note).font(.subheadline).foregroundStyle(Look.quietText) }
            }
            .multilineTextAlignment(.leading)
            Spacer()
            TeenTags(ids: teenIds)
            Chevron()
        }
        .foregroundStyle(Look.text)
        .frame(minHeight: 44)
        .contentShape(.rect)
    }
}

struct Chevron: View {
    var body: some View {
        Image(systemName: "chevron.right").foregroundStyle(Look.edge).accessibilityHidden(true)
    }
}

/// What the parent has said, under what it answers.
struct Labelled: View {
    let label: String
    let text: String
    var isBold = false

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label).font(.subheadline).foregroundStyle(Look.quietText)
            Text(text).fontWeight(isBold ? .semibold : .regular)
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
    /// A screen of text on the app's background, under a header when it has one.
    func page(_ header: PageHeader? = nil) -> some View {
        ScrollView {
            VStack(spacing: 0) {
                header
                self.padding(Look.margin).frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .scrollBounceBehavior(.basedOnSize)
        .background(Look.background)
        .foregroundStyle(Look.text)
        .tint(Look.text)
    }

    /// The same, with buttons that stay at the bottom.
    func page(_ header: PageHeader? = nil, @ViewBuilder bottom: () -> some View) -> some View {
        page(header).safeAreaInset(edge: .bottom, spacing: 0) {
            VStack(spacing: 12, content: bottom)
                .padding(.horizontal, Look.margin)
                .padding(.vertical, 8)
                .frame(maxWidth: .infinity)
                .background(Look.background)
                .foregroundStyle(Look.text)
        }
    }

    /// The look of the one main button. Red only for the emergency number.
    func mainLabel(_ color: Color = Look.text) -> some View { modifier(MainLabel(color: color)) }

    /// A button or link that is only text.
    func linkStyle() -> some View {
        fontWeight(.medium).foregroundStyle(Look.text).underline().multilineTextAlignment(.leading).frame(minHeight: 44)
    }

    /// The look of every other button, for links too.
    func softLabel() -> some View {
        font(.headline)
            .foregroundStyle(Look.text)
            .multilineTextAlignment(.center)
            .padding(.horizontal, 16)
            .padding(.vertical, 8)
            .frame(maxWidth: .infinity, minHeight: 50)
            .overlay { Capsule().stroke(Look.edge) }
            .contentShape(.capsule)
    }

    /// Things that belong together. Never one in another.
    func card() -> some View {
        padding(16)
            .frame(maxWidth: .infinity, alignment: .topLeading)
            .background(Look.card, in: .rect(cornerRadius: Look.radius))
    }
}

private struct MainLabel: ViewModifier {
    let color: Color
    @Environment(\.isEnabled) private var isEnabled

    func body(content: Content) -> some View {
        content
            .font(.headline)
            .foregroundStyle(isEnabled ? Look.background : Look.quietText)
            .multilineTextAlignment(.center)
            .padding(.horizontal, 16)
            .padding(.vertical, 8)
            .frame(maxWidth: .infinity, minHeight: 50)
            .background(isEnabled ? color : Look.line, in: .capsule)
            .contentShape(.capsule)
    }
}
