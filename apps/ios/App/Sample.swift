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
            case "teens": return inStack(TeensScreen {})
            case "teens-empty": return AnyView(NavigationStack { TeensScreen {} }.environment(Account(teens: [])))
            case "hopes": return inStack(HopesScreen(isFirst: true) {})
            case "voice": return inStack(VoiceScreen(isFirst: true) { _ in })
            case "teen": return AnyView(TeenSheet(teen: teens[0]).environment(family))
            case "home": return home(feed)
            case "home-new": return home(HomeFeed(paused: false))
            case "home-early": return home(early)
            case "home-evening": return home(evening)
            case "tabs": return AnyView(MainScreen().environment(family))
            case "moments": return tab(MomentsContent(moments: moments, only: .constant(nil), hasLoaded: true, problem: nil, more: nil))
            case "moment": return inStack(MomentScreen(moment: moments[1]))
            case "patterns": return tab(PatternsContent(found: found, moments: moments, problem: nil))
            case "pattern": return inStack(PatternScreen(pattern: found.patterns[1], moments: Array(moments.prefix(3))))
            case "goals": return tab(GoalsContent(goals: goals, tried: moments, learned: learned, problem: nil, tick: { _ in }, makeGoal: { _ in }))
            case "learned": return inStack(LearnedContent(learned: learned, problem: nil, makeGoal: { _ in }))
            case "follow-up": return chat(followUp)
            case "first-chat": return chat(firstChat)
            case "offer": return chat(offer)
            case "goal-chat": return chat(goalChat)
            case "chat": return chat(story(upTo: 4))
            case "summary": return chat(story(upTo: 8))
            case "stopped": return chat(story(upTo: 2), help: Help.about(.teenAtRisk, in: .GB))
            case "source": return AnyView(SourceSheet(source: source))
            case "steps": return AnyView(StepsSheet(chat: story(upTo: 4)))
            case "help": return AnyView(GetHelpScreen())
            case "you": return inStack(YouScreen())
            case "privacy": return inStack(PrivacyScreen(agreed: true))
            case "download": return inStack(DownloadScreen())
            default: return nil
            }
        }

        private static func inStack(_ view: some View) -> AnyView { AnyView(NavigationStack { view }.environment(family)) }

        /// With the button that every tab has on its left.
        private static func tab(_ view: some View) -> AnyView {
            inStack(
                view.toolbar {
                    ToolbarItem(placement: .topBarLeading) { Button("You", systemImage: "person") {} }
                    ToolbarItem(placement: .topBarTrailing) { GetHelpButton() }
                })
        }

        private static func home(_ feed: HomeFeed) -> AnyView {
            tab(HomeContent(feed: feed, problem: nil, tick: { _ in }, notYet: { _ in }, makeGoal: { _ in }, reload: {}))
        }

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
            question: .init(
                about: "moment", id: "2", label: "The cancelled weekend", title: "How did your small step go?", text: "Ask what would have made it better, and just listen",
                action: "Tell me what you noticed", notYet: "I didn't get to it", teenIds: ["b"]
            ),
            goals: goals, laters: [.init(id: "l", title: "Fighting since summer", chatId: nil, teenIds: ["b"])], patterns: found.patterns.reversed(), learned: learned,
            header: header("You planned a small step with Bear", "It's been a few days, so I'm asking.", on: "chair")
        )

        private static let evening = HomeFeed(
            paused: false, goals: goals, patterns: found.patterns,
            header: header("Late evening is when it often happens", "You've told me that you recognise this.", on: "night-kitchen", isDark: true)
        )

        private static func header(_ title: String, _ text: String, on scene: String, isDark: Bool = false) -> HomeFeed.Header {
            .init(title: title, text: text, picture: picture("scenes", scene), isDark: isDark)
        }

        private static func picture(_ kind: String, _ name: String) -> URL? { URL(string: "https://api.camic.app/pictures/\(kind)/\(name)") }

        private static let early = HomeFeed(
            paused: false, step: .init(momentId: "1", title: "Sit in the same room for ten minutes, without bringing it up", text: "I'll ask how it went in a few days.", teenIds: ["b"]),
            moments: [moments[1]], laters: [.init(id: "l", title: "Fighting since summer", chatId: nil, teenIds: ["b"])], lookingFor: .init(count: 1, needed: 3, teenIds: ["b"]),
            remindAt: "2027-01-08T19:00:00.000Z",
            header: header("Your small step with Bear", "Sit in the same room for ten minutes, without bringing it up", on: "living-room")
        )

        /// Dated back from today, so that weeks and the timeline always have something in them.
        private static let moments = [
            moment("1", 1, "Straight to her room", "They were worn out", ["b"], strength: 2, nil),
            moment("2", 6, "The test he didn't mention", "Afraid I'd be disappointed", ["s"], FollowUp(happened: "He told me more", lead: .helped, note: "I kept it short")),
            moment("3", 8, "The cancelled weekend", "She wanted a say in it", ["b"], nil),
            moment("4", 16, "Shouting on the stairs", "They were both worn out", ["b", "s"], strength: 2, nil),
            moment("5", 27, "Phone at midnight", "Something with a friend", ["b"], strength: 2, FollowUp(happened: "It's been calmer", lead: .helped, note: "We agreed on a time together")),
        ]

        private static let things: [String: String] = ["1": "bag", "2": "book", "3": "tent", "4": "stairs", "5": "phone"]

        private static func moment(_ id: String, _ daysAgo: Int, _ title: String, _ angle: String, _ teenIds: [String], strength: Int = 1, _ followUp: FollowUp?) -> Moment {
            let day = Calendar.current.date(byAdding: .day, value: -daysAgo, to: .now) ?? .now
            return Moment(
                id: id, title: title, whatHappened: "The light was still on at midnight, and it ended in shouting.", firstFeeling: "Mostly worried", otherAngle: angle,
                step: "Knock, leave something warm to drink, and go", strength: strength, happenedOn: day.formatted(.day), teenIds: teenIds, followUp: followUp, chatIds: ["1"], picture: picture("things", things[id] ?? "mug")
            )
        }

        private static let found = Found(
            patterns: [
                .init(key: "1", title: "It often starts right after school", text: "5 of 9 moments about Bear began when school had just ended.", teenIds: ["b"], momentIds: ["1", "3", "4", "5", "6"], picture: picture("things", "bag"), answer: .yes),
                .init(
                    key: "2", title: "It is often about a screen", text: "3 of 7 moments about Sparrow were about a phone or another screen. Three is few, so it may be chance.", teenIds: ["s"],
                    momentIds: ["1", "3", "4"], picture: picture("things", "phone"), answer: nil
                ),
            ],
            underneath: [
                .init(teenIds: ["b"], count: 6, reasons: [.init(title: "They were worn out", count: 3), .init(title: "Something with a friend", count: 2), .init(title: "They wanted a say", count: 1)])
            ]
        )

        private static let learned: [Learned] = [
            .init(
                key: "nearby", title: "Being nearby has helped", text: "You've told me so 3 times. The last time was after “The slammed door”.",
                advice: "Do something of your own where they can see you, and let them start.", why: source, teenIds: ["b", "s"], isGoal: false
            ),
            .init(
                key: "waited", title: "Giving it time has helped", text: "You've told me so twice. The last time was after “Phone at midnight”.",
                advice: "Say hi when they come home, and save one question for later in the evening.", why: source, teenIds: ["b"], isGoal: true
            ),
        ]

        private static let goals: [Goal] = [
            .init(id: "1", title: "Wait until after dinner before I ask about the day", step: nil, done: true, teenIds: ["b"], followUp: nil),
            .init(id: "2", title: "Say I'm glad he told me, before I ask why", step: nil, done: false, teenIds: ["s"], followUp: FollowUp(happened: "He told me more", lead: .helped, note: "I kept it to one sentence")),
            .init(id: "3", title: "Stay calm when the door shuts", step: "I do it once this week", done: false, teenIds: ["b"], followUp: nil),
        ]

        private static func turn(_ index: Int, _ lines: [String], _ choices: [String] = [], isScale: Bool = false, answer: String? = nil) -> Chat.Turn {
            .init(index: index, step: 0, lines: lines, choices: choices, isScale: isScale, why: nil, soFar: [], answer: answer)
        }

        private static let hello = ["Hi, I'm Camic. You said you'd like fewer fights, so let's start there.", "What made you open Camic today?"]

        private static let firstChat = Chat(
            id: "3", title: "New chat", status: .open, steps: ["What's on your mind"],
            turns: [turn(0, hello, answer: "Something that happened"), turn(1, ["Who is this about?"], ["Bear", "Sparrow", "More than one"])], teenIds: []
        )

        private static let offer = Chat(
            id: "3", title: "New chat", status: .done, steps: ["What's on your mind"],
            turns: [
                turn(0, hello, answer: "Something that happened"), turn(1, ["Who is this about?"], answer: "Bear"),
                turn(2, ["What happened? Tell it the way it comes, and leave out names."], answer: "I asked about school, and the door slammed. We've been fighting since summer."),
                turn(3, ["Thanks for telling me. It sounds like this one stayed with you.", "Let's give it a chat of its own, so we can take it slowly."]),
            ],
            teenIds: ["b"], offer: .init(laterId: "l", title: "The slammed door", whatHappened: "I asked about school")
        )

        private static let goalChat = Chat(
            id: "4", title: "Your goal", status: .open, steps: ["Your goal"],
            turns: [
                turn(0, ["What would you like to work towards? Pick something you can do, whatever your teen does."], answer: "Stay calm when it gets loud"),
                turn(1, ["How close are you today? 0 is not at all, and 10 is all the way there."], (0...10).map(String.init), isScale: true),
            ],
            teenIds: ["b"]
        )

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
