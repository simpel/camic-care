import SwiftUI

/// Where in the chat they are, at the very bottom. Tap it for all the steps.
struct StepsBar: View {
    let chat: Chat
    let open: () -> Void

    var body: some View {
        Button(action: open) {
            VStack(spacing: 6) {
                Capsule().fill(Look.edge).frame(width: 36, height: 4)
                HStack(alignment: .firstTextBaseline) {
                    Text(chat.steps[now]).font(Look.rowTitle)
                    Spacer()
                    Text("\(now + 1) of \(chat.steps.count)").font(.subheadline).monospacedDigit().foregroundStyle(Look.quietText)
                    Image(systemName: "chevron.up").font(.footnote).foregroundStyle(Look.quietText)
                }
                .padding(.vertical, 8)
            }
            .foregroundStyle(Look.text)
            .padding(.horizontal, Look.margin)
            .padding(.top, 8)
            .background { UnevenRoundedRectangle(topLeadingRadius: Look.radius, topTrailingRadius: Look.radius).fill(Look.card).ignoresSafeArea(edges: .bottom) }
        }
        .buttonStyle(.plain)
        .accessibilityElement()
        .accessibilityLabel("Step \(now + 1) of \(chat.steps.count): \(chat.steps[now])")
        .accessibilityHint("Shows all steps")
        .accessibilityAddTraits(.isButton)
        .accessibilityAction { open() }
    }

    private var now: Int { chat.stepNow }
}

struct StepsSheet: View {
    let chat: Chat
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 4) {
                ForEach(Array(chat.steps.enumerated()), id: \.offset) { index, step in
                    let isNow = index == chat.stepNow
                    HStack(spacing: 14) {
                        Image(systemName: index < chat.stepNow ? "checkmark.circle.fill" : "\(index + 1).circle\(isNow ? ".fill" : "")")
                            .font(.title2)
                            .foregroundStyle(index <= chat.stepNow ? Look.tint : Look.edge)
                            .accessibilityLabel(index < chat.stepNow ? "Done" : "Step \(index + 1)")
                        Text(step).font(isNow ? Look.rowTitle : .body)
                        Spacer(minLength: 8)
                        if isNow { Text("You're here").font(.subheadline).foregroundStyle(Look.quietText) }
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 8)
                    .background(isNow ? Look.card : .clear, in: .rect(cornerRadius: 14))
                    .accessibilityElement(children: .combine)
                }
            }
            .page()
            .navigationTitle("Steps in this chat")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close", systemImage: "xmark") { dismiss() } } }
        }
        .presentationDetents([.medium, .large])
    }
}

extension Chat {
    fileprivate var stepNow: Int { turns.last?.step ?? 0 }
}
