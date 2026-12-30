import SwiftUI

/// Everything said in a chat, oldest first, with answers to tap under the last question.
struct ChatLog: View {
    let chat: Chat?
    let sending: String?
    let explain: (Chat.Source) -> Void
    let answer: (String) -> Void
    @Environment(Account.self) private var account

    var body: some View {
        if let chat {
            ForEach(chat.turns) { turn in
                let isWaiting = turn.answer == nil && chat.status == .open
                said(turn.lines.first ?? "")
                if !turn.soFar.isEmpty { Summary(parts: turn.soFar) }
                ForEach(turn.lines.dropFirst(), id: \.self) { said($0) }
                if isWaiting, let why = turn.why {
                    Button("Why I'm asking this", systemImage: "info.circle") { explain(why) }
                        .font(.subheadline.weight(.medium))
                        .linkStyle()
                        .padding(.top, -10)
                }
                if let mine = turn.answer { wrote(mine) }
                if isWaiting, sending == nil, !turn.choices.isEmpty {
                    if turn.isScale { scale(turn.choices) } else { choices(turn.choices) }
                }
            }
        } else {
            ProgressView().frame(maxWidth: .infinity)
        }
        if let sending {
            wrote(sending)
            Thinking()
        }
    }

    private func said(_ text: String) -> some View {
        Text(text).padding(.trailing, 16).frame(maxWidth: .infinity, alignment: .leading)
    }

    private func wrote(_ text: String) -> some View {
        Text(text)
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
            .background(Look.mine, in: .rect(topLeadingRadius: 20, bottomLeadingRadius: 20, bottomTrailingRadius: 6, topTrailingRadius: 20))
            .padding(.leading, 60)
            .frame(maxWidth: .infinity, alignment: .trailing)
            .accessibilityLabel("You: \(text)")
    }

    private func choices(_ choices: [String]) -> some View {
        VStack(spacing: 0) {
            ForEach(choices, id: \.self) { choice in
                Button { answer(choice) } label: {
                    HStack(spacing: 10) {
                        if let teen = account.teens.first(where: { $0.nickname == choice }) { TeenMark(teen: teen) }
                        Text(choice).fontWeight(.medium).multilineTextAlignment(.leading)
                        Spacer(minLength: 8)
                        Image(systemName: "arrow.up").font(.subheadline.weight(.semibold)).foregroundStyle(Look.tint).accessibilityHidden(true)
                    }
                    .foregroundStyle(Look.text)
                    .padding(.vertical, 12)
                    .frame(minHeight: 48)
                    .contentShape(.rect)
                }
                if choice != choices.last { Divider().overlay(Look.line) }
            }
        }
        .padding(.horizontal, 16)
        .background(Look.card, in: .rect(cornerRadius: Look.radius))
    }

    private func scale(_ choices: [String]) -> some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 48), spacing: 8)], spacing: 8) {
            ForEach(choices, id: \.self) { choice in
                Button { answer(choice) } label: {
                    Text(choice)
                        .font(.headline)
                        .monospacedDigit()
                        .foregroundStyle(Look.text)
                        .frame(maxWidth: .infinity, minHeight: 48)
                        .background(Look.card, in: .capsule)
                }
            }
        }
    }
}

private struct Summary: View {
    let parts: [Chat.SoFar]

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            // The new angle is what they came for.
            ForEach(parts, id: \.self) { Labelled(label: $0.label, text: $0.text, isBold: $0.label == "It could also be") }
        }
        .card()
    }
}

/// The moment a chat has picked out, ready for a chat of its own.
struct OfferCard: View {
    let offer: Chat.Offer
    let teenIds: [String]
    let start: (Date, Set<String>) async -> Void
    @State private var day = Date.now
    @State private var about: Set<String> = []
    @Environment(Account.self) private var account

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(offer.title).font(Look.subtitle)
                Text("A chat of its own, about five minutes").foregroundStyle(Look.quietText)
            }
            DatePicker("When was it?", selection: $day, in: ...Date.now, displayedComponents: .date)
            if teenIds.isEmpty, account.teens.count > 1 { TeenChoice(chosen: $about) }
            MainButton("Start") { await start(day, teenIds.isEmpty ? about : Set(teenIds)) }
        }
        .card()
    }
}

private struct Thinking: View {
    var body: some View {
        Image(systemName: "ellipsis")
            .font(.title2)
            .symbolEffect(.variableColor.iterative)
            .foregroundStyle(Look.quietText)
            .accessibilityLabel("Camic is writing")
    }
}
