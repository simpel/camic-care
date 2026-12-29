#if DEBUG
    import SwiftUI

    /// Screens with made-up content and no server, for screenshots: launch the app with `-sample chat`.
    /// The names are in .github/workflows/ios.yml.
    enum Sample {
        static func named(in arguments: [String]) -> AnyView? {
            guard let flag = arguments.firstIndex(of: "-sample"), arguments.indices.contains(flag + 1) else { return nil }
            switch arguments[flag + 1] {
            case "welcome": return AnyView(WelcomeScreen())
            case "email": return inStack(EmailScreen())
            case "code": return inStack(CodeScreen(email: "you@example.com"))
            case "before": return AnyView(BeforeScreen(agreed: false))
            case "home": return inStack(HomeContent(chats: chats, isPaused: false, hasLoaded: true, problem: nil).toolbar { GetHelpButton() })
            case "new-chat": return chat(nil)
            case "chat": return chat(story(upTo: 4))
            case "summary": return chat(story(upTo: 8))
            case "stopped": return chat(story(upTo: 2), help: Help.about(.teenAtRisk, in: .GB))
            case "source": return AnyView(SourceSheet(source: source))
            case "steps": return AnyView(StepsSheet(chat: story(upTo: 4)))
            case "help": return AnyView(GetHelpScreen())
            case "you": return AnyView(YouScreen())
            default: return nil
            }
        }

        private static func inStack(_ view: some View) -> AnyView { AnyView(NavigationStack { view }) }

        private static func chat(_ chat: Chat?, help: Help? = nil) -> AnyView {
            inStack(ChatScreen(ChatSession(account: Account(), chat: chat, help: help)))
        }

        private static let chats: [Chat.Summary] = [
            .init(id: "1", title: "The slammed door", status: .open),
            .init(id: "2", title: "Phone at midnight", status: .done),
            .init(id: "3", title: "Dinner in silence", status: .done),
        ]

        private static let source = Chat.Source(
            id: "need",
            method: "Look for the need behind a behaviour",
            comesFrom: "Connect, a programme for parents of teens",
            testedOn: "24 parents in an online study. No comparison group, so the evidence is early",
            whatCamicChanged: "AI suggests the possibilities. Connect has a trained leader",
            reviewedByClinician: false,
            url: URL(string: "https://pmc.ncbi.nlm.nih.gov/articles/PMC9965466/")!
        )

        /// The first turns of one chat. The last one waits for an answer.
        private static func story(upTo count: Int) -> Chat {
            let step = "Sit in the same room for ten minutes, without bringing it up"
            let all: [(step: Int, lines: [String], choices: [String], answer: String)] = [
                (0, ["In this chat we look at just that moment.", "What happened right before it?"], [], "I asked how school went"),
                (0, ["So you asked about school, and the door slammed.", "What did that feel like?"], ["Like they don't respect me", "Like I'd done something wrong"], "Like I'd done something wrong"),
                (0, ["That's a hard thing to be met with.", "How strong is that feeling right now?"], ["Very strong", "Quite strong", "It's fading"], "Quite strong"),
                (
                    1, ["There is often something underneath a moment like this. Only your teen knows what, but here are three possibilities.", "Does any of them ring true?"],
                    ["Something at school had hurt them", "They were checking that I'd stay, even at their worst", "They were worn out, and one more question was too much", "None of these"],
                    "Something at school had hurt them"
                ),
                (1, ["What makes you think it could be that?"], ["Something I noticed", "It's just a feeling"], "Something I noticed"),
                (1, ["Worth holding on to, even if we don't know yet.", "What do you think they needed from you right then?"], ["To know I'm still here", "Some space"], "To know I'm still here"),
                (2, ["You can show that without having to talk about it.", "Which of these could you do this week?"], [step, "Knock, leave something warm to drink, and go"], step),
                (2, ["Here is where you got to.", "How does it feel now, compared to when we started?"], ["A bit lighter", "The same", "Heavier"], "A bit lighter"),
            ]
            let turns = all.prefix(count).enumerated().map { index, turn in
                Chat.Turn(index: index, step: turn.step, lines: turn.lines, choices: turn.choices, why: source, answer: index == count - 1 ? nil : turn.answer)
            }
            let isAtEnd = count == all.count
            return Chat(
                id: "1", title: "The slammed door", status: .open, steps: ["What happened", "Another angle", "One small step"], turns: turns,
                soFar: .init(firstFeeling: "Like I'd done something wrong", otherAngle: "Something at school had hurt them", step: isAtEnd ? step : nil)
            )
        }
    }
#endif
