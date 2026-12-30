import MCP
import SwiftUI

/// What the parent wants to do. Never how the teen should behave.
struct GoalsScreen: View {
    @Binding var path: [Place]
    @Environment(Account.self) private var account
    @Environment(\.isInFront) private var isInFront
    @State private var goals: [Goal]?
    @State private var tried: [Moment] = []
    @State private var learned: [Learned] = []
    @State private var problem: String?

    var body: some View {
        GoalsContent(goals: goals, tried: tried, learned: learned, problem: problem, tick: tick) { advice in
            do {
                try await account.makeGoal(of: advice)
                await load()
            } catch {
                problem = reason(error)
            }
        }
        .task(id: isInFront) { if isInFront { await load() } }
        .refreshable { await load() }
    }

    private func load() async {
        do {
            async let moments = account.moments([:])
            async let advice = account.learned()
            let new = try await account.ask("goals_list", as: GoalList.self).goals
            tried = try await moments.filter { $0.step != nil }
            learned = try await advice
            goals = new
            problem = nil
        } catch is CancellationError {
        } catch {
            problem = reason(error)
        }
    }

    /// Ticking one off leads straight to how it went.
    private func tick(_ goal: Goal) {
        Task {
            do {
                try await account.tick(goal)
                await load()
                if !goal.done { path.append(.chat(.followUp(about: "goal", id: goal.id))) }
            } catch {
                problem = reason(error)
            }
        }
    }

    nonisolated private struct GoalList: Decodable, Sendable { let goals: [Goal] }
}

struct GoalsContent: View {
    let goals: [Goal]?
    let tried: [Moment]
    let learned: [Learned]
    let problem: String?
    let tick: (Goal) -> Void
    let makeGoal: (Learned) async -> Void
    @State private var only: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 32) {
            TeenFilter(only: $only)
            Problem(text: problem)
            if let goals {
                GoalList(goals: goals.filter { isShown($0.teenIds) }, asks: true, tick: tick)
                let steps = tried.filter { isShown($0.teenIds) }.prefix(5)
                if !steps.isEmpty {
                    Part(title: "Steps you've chosen") {
                        MomentRows(moments: Array(steps), title: { $0.step ?? "" }) { $0.followUp?.happened ?? "You haven't told me how it went" }
                    }
                }
                if let advice = learned.first(where: { !$0.isGoal && isShown($0.teenIds) }) {
                    Part(title: "A goal I'd suggest") { LearnedCard(learned: advice) { await makeGoal(advice) } }
                }
            } else if problem == nil {
                ProgressView().frame(maxWidth: .infinity)
            }
        }
        .page(PageHeader(title: "Goals", text: "What you do, never how your teen should behave.", color: Look.mint, object: "mug"))
    }

    private func isShown(_ teenIds: [String]) -> Bool { only.map(teenIds.contains) ?? true }
}
