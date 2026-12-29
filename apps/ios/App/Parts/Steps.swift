import SwiftUI

/// Where in the chat they are. Tap it for all the steps.
struct StepsBar: View {
    let chat: Chat
    let open: () -> Void

    var body: some View {
        Button(action: open) {
            VStack(spacing: 7) {
                HStack(alignment: .firstTextBaseline) {
                    Text(chat.steps[now]).font(Look.rowTitle)
                    Spacer()
                    Text("\(now + 1) of \(chat.steps.count)").font(.subheadline).monospacedDigit().foregroundStyle(Look.quietText)
                    Image(systemName: "chevron.down").font(.footnote).foregroundStyle(Look.quietText)
                }
                HStack(spacing: 6) {
                    ForEach(chat.steps.indices, id: \.self) { Capsule().fill($0 <= now ? Look.tint : Look.stepsLeft).frame(height: 6) }
                }
            }
            .foregroundStyle(Look.text)
            .padding(.horizontal, Look.margin)
            .padding(.vertical, 8)
            .background(Look.background)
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
            VStack(alignment: .leading, spacing: 18) {
                ForEach(Array(chat.steps.enumerated()), id: \.offset) { index, step in
                    HStack(spacing: 14) {
                        Image(systemName: index < chat.stepNow ? "checkmark.circle.fill" : "\(index + 1).circle\(index == chat.stepNow ? ".fill" : "")")
                            .font(.title2)
                            .foregroundStyle(index <= chat.stepNow ? Look.tint : Look.edge)
                            .accessibilityLabel(index < chat.stepNow ? "Done" : "Step \(index + 1)")
                        VStack(alignment: .leading) {
                            Text(step).fontWeight(index == chat.stepNow ? .semibold : .regular)
                            if index == chat.stepNow { Text("You're here").font(.subheadline).foregroundStyle(Look.quietText) }
                        }
                    }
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
