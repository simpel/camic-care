import MCP
import SwiftUI

/// Who the parent writes about. Comes before the first chat, and is under You after that.
struct TeensScreen: View {
    let next: () -> Void
    @Environment(Account.self) private var account
    @State private var edited: Teen?
    @State private var isAdding = false

    var body: some View {
        VStack(spacing: 12) {
            if account.teens.isEmpty {
                empty
            } else {
                ForEach(account.teens) { teen in
                    Button { edited = teen } label: { row(teen) }
                }
                Button { isAdding = true } label: {
                    HStack(spacing: 20) {
                        Image(systemName: "plus").accessibilityHidden(true)
                        Text("Add another teen")
                        Spacer()
                    }
                    .foregroundStyle(Look.text)
                    .padding(.horizontal, 28)
                    .frame(minHeight: 72)
                    .dashed(RoundedRectangle(cornerRadius: Look.radius))
                    .contentShape(.rect)
                }
            }
        }
        .page(PageHeader(title: "Who is this about?", color: Look.yellow, object: "bag")) {
            if account.teens.isEmpty {
                MainButton("Add your teen") { isAdding = true }
                Button("Skip for now", action: next).linkStyle()
            } else {
                MainButton("Continue") { next() }
            }
        }
        .toolbar { GetHelpButton() }
        .sheet(isPresented: $isAdding) { TeenSheet(teen: nil) }
        .sheet(item: $edited) { TeenSheet(teen: $0) }
    }

    private var empty: some View {
        VStack(spacing: 14) {
            Button { isAdding = true } label: {
                Image(systemName: "plus").font(.largeTitle).foregroundStyle(Look.text).frame(width: 148, height: 148).dashed(Circle()).contentShape(.circle)
            }
            .accessibilityLabel("Add your teen")
            Text("No one here yet").font(Look.subtitle)
            Text("Add your teen, so I know who you mean. If you have more than one, add them one at a time.").multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(.top, 40)
        .padding(.horizontal, 24)
    }

    private func row(_ teen: Teen) -> some View {
        HStack(spacing: 14) {
            TeenMark(teen: teen, size: 52)
            VStack(alignment: .leading, spacing: 2) {
                Text(teen.nickname).font(Look.subtitle)
                if !teen.more.isEmpty { Text(teen.more).font(.subheadline).foregroundStyle(Look.quietText) }
            }
            Spacer()
            Text("Edit").foregroundStyle(Look.tint)
        }
        .foregroundStyle(Look.text)
        .card()
    }
}

extension Teen {
    var more: String { [age?.name, identity].compactMap(\.self).joined(separator: ", ") }
}

struct TeenSheet: View {
    let teen: Teen?
    @Environment(Account.self) private var account
    @Environment(\.dismiss) private var dismiss
    @State private var nickname: String
    @State private var age: Teen.Age?
    @State private var identity: String
    @State private var isRemoving = false
    @State private var problem: String?

    init(teen: Teen?) {
        self.teen = teen
        _nickname = State(initialValue: teen?.nickname ?? "")
        _age = State(initialValue: teen?.age)
        _identity = State(initialValue: teen?.identity ?? "")
    }

    var body: some View {
        WriteSheet(title: teen?.nickname ?? "Your teen", action: teen == nil ? "Add" : "Save", canSave: !nickname.trimmed.isEmpty, save: save) {
            WriteField(label: "What should I call your teen?", note: "A word only you would recognise, not a name.", text: $nickname, limit: 30)
            Choice(title: "Age", options: Teen.Age.allCases.map { Optional($0) }, name: { $0?.name ?? "" }, chosen: $age)
            VStack(alignment: .leading, spacing: 8) {
                WriteField(label: "How does your teen identify?", note: "So I use the right words. Leave it blank if you're not sure.", text: $identity, limit: 40)
                HStack(spacing: 8) {
                    ForEach(["Girl", "Boy", "Non-binary"], id: \.self) { word in
                        Button(word) { identity = word }.buttonStyle(.bordered).buttonBorderShape(.capsule).accessibilityAddTraits(identity == word ? .isSelected : [])
                    }
                }
            }
            if let teen {
                Problem(text: problem)
                Button("Remove \(teen.nickname)", role: .destructive) { isRemoving = true }
                    .foregroundStyle(.red)
                    .frame(minHeight: 44)
                    .confirmationDialog("Remove \(teen.nickname)?", isPresented: $isRemoving, titleVisibility: .visible) {
                        Button("Remove", role: .destructive) { remove(teen) }
                    } message: {
                        Text("Chats, moments and goals that are only about \(teen.nickname) are deleted for good. This can't be undone.")
                    }
            }
        }
    }

    private func save() async throws -> Account.Saved {
        var input: [String: Value] = [
            "nickname": .string(nickname.trimmed),
            "age": age.map { .string($0.rawValue) } ?? .null,
            "identity": identity.trimmed.isEmpty ? .null : .string(identity.trimmed),
        ]
        if let teen { input["teenId"] = .string(teen.id) }
        let saved = try await account.save(teen == nil ? "teens_add" : "teens_update", input)
        if saved.isSaved { try await account.loadTeens() }
        return saved
    }

    private func remove(_ teen: Teen) {
        Task {
            do {
                try await account.remove(teen)
                dismiss()
            } catch {
                problem = reason(error)
            }
        }
    }
}

extension String {
    fileprivate var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
}
