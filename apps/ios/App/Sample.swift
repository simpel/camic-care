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
            case "teens": return inStack(TeensScreen { MainButton("Continue") {} })
            case "teen": return AnyView(TeenSheet(teen: teens[0]).environment(family))
            case "home": return inStack(HomeContent(feed: feed, problem: nil).toolbar { GetHelpButton() })
            case "home-evening": return inStack(HomeContent(feed: evening, problem: nil).toolbar { GetHelpButton() })
            case "tabs": return AnyView(MainScreen().environment(family))
            case "moments": return inStack(MomentsContent(moments: moments, only: .constant(nil), hasLoaded: true, problem: nil, more: nil).toolbar { GetHelpButton() })
            case "moment": return inStack(MomentScreen(moment: moments[1]))
            case "patterns": return inStack(PatternsContent(patterns: patterns, problem: nil, answer: { _, _ in }).toolbar { GetHelpButton() })
            case "goals": return inStack(GoalsContent(goals: goals, problem: nil, tick: { _ in }, add: {}).toolbar { GetHelpButton() })
            case "add-goal": return AnyView(AddGoalSheet().environment(family))
            case "follow-up": return chat(followUp)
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

        private static func inStack(_ view: some View) -> AnyView { AnyView(NavigationStack { view }.environment(family)) }

        private static func chat(_ chat: Chat?, help: Help? = nil) -> AnyView {
            inStack(ChatScreen(ChatSession(account: family, chat: chat, help: help)))
        }

        private static let teens: [Teen] = [
            .init(id: "b", nickname: "Bear", age: .from13to15, identity: "Girl", color: 0),
            .init(id: "s", nickname: "Sparrow", age: .from16to17, identity: "Boy", color: 1),
        ]
        private static let family = Account(teens: teens)

        private static let feed = HomeFeed(
            paused: false,
            cards: [
                .init(about: "chat", id: "1", label: "Go on where you were", title: "The slammed door", text: nil, action: "Go on", teenIds: ["b"]),
                .init(about: "moment", id: "2", label: "How did this go?", title: "Phone at midnight", text: "Knock, leave something warm to drink, and go", action: "Tell me how it went", teenIds: ["b"]),
                .init(about: "moment", id: "3", label: "Your step this week", title: "Do something ordinary together, and let it be quiet", text: "In a few days I'll ask how it went.", action: nil, teenIds: ["b", "s"]),
            ],
            header: .init(
                title: "Your step with Bear this week", text: "Do something ordinary together, and let it be quiet",
                picture: URL(string: "https://api.camic.app/pictures/scenes/living-room"), isDark: false
            )
        )

        private static let evening = HomeFeed(
            paused: false, cards: [],
            header: .init(
                title: "How did it go with Bear?", text: "Knock, leave something warm to drink, and go",
                picture: URL(string: "https://api.camic.app/pictures/scenes/night-kitchen"), isDark: true
            )
        )

        private static let moments = [
            moment("1", "The test he didn't mention", "Afraid I'd be disappointed", ["s"], nil),
            moment("2", "Phone at midnight", "Something with a friend", ["b"], FollowUp(happened: "It's been calmer", lead: .helped, note: "We agreed on a time together")),
            moment("3", "Shouting on the stairs", "They were both worn out", ["b", "s"], nil),
        ]

        private static func moment(_ id: String, _ title: String, _ angle: String, _ teenIds: [String], _ followUp: FollowUp?) -> Moment {
            Moment(
                id: id, title: title, whatHappened: "The light was still on at midnight, and it ended in shouting.", firstFeeling: "Mostly worried", otherAngle: angle,
                step: "Knock, leave something warm to drink, and go", happenedOn: "2026-12-1\(id)", teenIds: teenIds, followUp: followUp, chatIds: ["1"]
            )
        }

        private static let patterns: [Pattern] = [
            .init(key: "1", title: "It often starts right after school", text: "5 of 9 moments about Bear began when school had just ended.", teenIds: ["b"], answer: .yes),
            .init(key: "2", title: "It is often about a screen", text: "3 of 7 moments about Sparrow were about a phone or another screen. Three is few, so it may be chance.", teenIds: ["s"], answer: nil),
        ]

        private static let goals: [Goal] = [
            .init(id: "1", title: "Wait until after dinner before I ask about the day", done: true, teenIds: ["b"], followUp: nil),
            .init(id: "2", title: "Say I'm glad he told me, before I ask why", done: false, teenIds: ["s"], followUp: FollowUp(happened: "He told me more", lead: .helped, note: "I kept it to one sentence")),
        ]

        private static let followUp = Chat(
            id: "2", title: "Phone at midnight", status: .done, steps: ["Since we talked"],
            turns: [
                .init(index: 0, step: 0, lines: ["We talked about this a while ago.", "How have things been since?"], choices: [], why: nil, soFar: [], answer: "It's been calmer"),
                .init(index: 1, step: 0, lines: ["What do you think helped?"], choices: [], why: nil, soFar: [], answer: "We agreed on a time together"),
                .init(
                    index: 2, step: 0, lines: ["Thank you. It's saved with the moment."], choices: [], why: nil,
                    soFar: [.init(label: "Since we talked", text: "It's been calmer"), .init(label: "What helped", text: "We agreed on a time together")], answer: nil
                ),
            ],
            teenIds: ["b"]
        )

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
            let soFar = [
                Chat.SoFar(label: "First it felt like", text: all[1].answer), Chat.SoFar(label: "It could also be", text: all[3].answer), Chat.SoFar(label: "Your step this week", text: step),
            ]
            let turns = all.prefix(count).enumerated().map { index, turn in
                Chat.Turn(index: index, step: turn.step, lines: turn.lines, choices: turn.choices, why: source, soFar: index == all.count - 1 ? soFar : [], answer: index == count - 1 ? nil : turn.answer)
            }
            return Chat(id: "1", title: "The slammed door", status: .open, steps: ["What happened", "Another angle", "One small step"], turns: turns, teenIds: ["b"])
        }
    }
#endif
