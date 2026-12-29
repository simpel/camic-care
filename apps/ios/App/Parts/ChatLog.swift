import SwiftUI

/// Everything said in a chat, oldest first, with answers to tap under the last question.
struct ChatLog: View {
    let chat: Chat?
    let isNew: Bool
    let sending: String?
    let explain: (Chat.Source) -> Void
    let answer: (String) -> Void

    var body: some View {
        if isNew {
            said("Tell me about one moment with your teen that stayed with you.")
            said("Leave out names, so nobody can be recognised.")
        } else if let chat {
            ForEach(chat.turns) { turn in
                let isWaiting = turn.answer == nil && chat.status == .open
                said(turn.lines.first ?? "")
                if turn.index == summaryAfter { Summary(soFar: chat.soFar) }
                ForEach(turn.lines.dropFirst(), id: \.self) { said($0) }
                if isWaiting, let why = turn.why {
                    Button("Why I'm asking this", systemImage: "info.circle") { explain(why) }
                        .font(.subheadline.weight(.medium))
                        .frame(minHeight: 44)
                        .padding(.top, -10)
                }
                if let mine = turn.answer { wrote(mine) }
                if isWaiting, sending == nil { choices(turn.choices) }
            }
        } else {
            ProgressView().frame(maxWidth: .infinity)
        }
        if let sending {
            wrote(sending)
            Thinking()
        }
    }

    /// The question right after the step was picked starts with where the parent got to.
    private var summaryAfter: Int? {
        guard let chat, chat.soFar.step != nil, let picked = chat.turns.first(where: { $0.step == chat.steps.count - 1 }) else { return nil }
        return picked.index + 1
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
        VStack(alignment: .leading, spacing: 8) {
            ForEach(choices, id: \.self) { choice in
                Button { answer(choice) } label: {
                    Text(choice)
                        .fontWeight(.medium)
                        .multilineTextAlignment(.leading)
                        .foregroundStyle(Look.text)
                        .padding(.horizontal, 18)
                        .padding(.vertical, 10)
                        .frame(minHeight: 46)
                        .background(Look.card, in: .rect(cornerRadius: 23))
                        .overlay { RoundedRectangle(cornerRadius: 23).stroke(Look.edge) }
                }
            }
        }
    }
}

private struct Summary: View {
    let soFar: Chat.SoFar

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            part("First it felt like", soFar.firstFeeling)
            part("It could also be", soFar.otherAngle)
            part("Your step this week", soFar.step)
        }
        .card()
    }

    @ViewBuilder private func part(_ title: String, _ text: String?) -> some View {
        if let text {
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.subheadline).foregroundStyle(Look.quietText)
                Text(text)
            }
            .accessibilityElement(children: .combine)
        }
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
