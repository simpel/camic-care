import MCP
import SwiftUI

/// What the parent wants to do. Never how the teen should behave.
struct GoalsScreen: View {
    @Environment(Account.self) private var account
    @Environment(\.isInFront) private var isInFront
    @Environment(\.open) private var open
    @State private var goals: [Goal]?
    @State private var problem: String?
    @State private var isAdding = false

    var body: some View {
        GoalsContent(goals: goals, problem: problem, tick: tick) { isAdding = true }
            .task(id: isInFront && !isAdding) { if isInFront && !isAdding { await load() } }
            .refreshable { await load() }
            .sheet(isPresented: $isAdding) { AddGoalSheet() }
    }

    private func load() async {
        do {
            goals = try await account.ask("goals_list", as: GoalList.self).goals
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
                _ = try await account.ask("goals_tick", ["goalId": .string(goal.id), "done": .bool(!goal.done)], as: OneGoal.self)
                await load()
                if !goal.done { open(.chat(.followUp(about: "goal", id: goal.id))) }
            } catch {
                problem = reason(error)
            }
        }
    }
}

nonisolated private struct GoalList: Decodable, Sendable { let goals: [Goal] }
nonisolated private struct OneGoal: Decodable, Sendable { let goal: Goal }

struct GoalsContent: View {
    let goals: [Goal]?
    let problem: String?
    let tick: (Goal) -> Void
    let add: () -> Void
    @State private var only: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text("Goals").font(Look.bigTitle).accessibilityAddTraits(.isHeader)
            Text("Things you want to do, whatever your teen does.")
            TeenFilter(only: $only)
            Problem(text: problem)
            if let goals {
                ForEach(goals.filter { only == nil || $0.teenIds.contains(only ?? "") }) { row($0) }
                Button("Add a goal", systemImage: "plus", action: add).font(.headline).frame(minHeight: 44)
            } else if problem == nil {
                ProgressView().frame(maxWidth: .infinity)
            }
        }
        .page()
    }

    private func row(_ goal: Goal) -> some View {
        HStack(alignment: .top, spacing: 8) {
            Button { tick(goal) } label: {
                Image(systemName: goal.done ? "checkmark.circle.fill" : "circle").font(.title2).foregroundStyle(Look.tint).frame(width: 44, height: 44)
            }
            .accessibilityLabel(goal.title)
            .accessibilityValue(goal.done ? "Done" : "Not done")
            VStack(alignment: .leading, spacing: 6) {
                Text(goal.title).font(Look.rowTitle).accessibilityHidden(true)
                if let followUp = goal.followUp { Text("\(followUp.label): \(followUp.note)").font(.subheadline).foregroundStyle(Look.quietText) }
                if goal.done {
                    NavigationLink("Tell me how it went", value: Place.chat(.followUp(about: "goal", id: goal.id))).font(.subheadline.weight(.medium)).frame(minHeight: 44)
                }
            }
            .padding(.top, 10)
            Spacer()
            TeenTags(ids: goal.teenIds).padding(.top, 8)
        }
        .card()
    }
}

struct AddGoalSheet: View {
    @Environment(Account.self) private var account
    @State private var title = ""
    @State private var about: Set<String> = []

    var body: some View {
        WriteSheet(title: "Add a goal", action: "Save", canSave: !title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty, save: save) {
            WriteField(label: "What do you want to do?", note: "Something you can do yourself, such as waiting until after dinner before you ask.", text: $title, limit: 200)
            if account.teens.count > 1 { TeenChoice(chosen: $about) }
        }
        .onAppear { if let only = account.teens.first, account.teens.count == 1 { about = [only.id] } }
    }

    private func save() async throws -> Account.Saved {
        try await account.save("goals_create", ["title": .string(title), "teenIds": .array(about.map(Value.string))])
    }
}
