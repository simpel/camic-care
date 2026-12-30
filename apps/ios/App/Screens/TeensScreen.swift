import MCP
import SwiftUI

/// Who the parent writes about. Comes before the first chat, and is under You after that.
struct TeensScreen<Bottom: View>: View {
    @ViewBuilder let bottom: Bottom
    @Environment(Account.self) private var account
    @State private var edited: Teen?
    @State private var isAdding = false

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text("Who is this about?").font(Look.title).accessibilityAddTraits(.isHeader)
            Text("Add your teen, so I know who you mean. If you have more than one, add them one at a time.")
            ForEach(account.teens) { teen in
                Button { edited = teen } label: {
                    HStack(spacing: 12) {
                        TeenMark(teen: teen)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(teen.nickname).font(Look.rowTitle)
                            if !teen.more.isEmpty { Text(teen.more).font(.subheadline).foregroundStyle(Look.quietText) }
                        }
                        Spacer()
                        Text("Edit").foregroundStyle(Look.tint)
                    }
                    .foregroundStyle(Look.text)
                    .frame(minHeight: 44)
                    .card()
                }
            }
            Button(account.teens.isEmpty ? "Add your teen" : "Add another teen", systemImage: "plus") { isAdding = true }.font(.headline).frame(minHeight: 44)
        }
        .page { bottom }
        .toolbar { GetHelpButton() }
        .sheet(isPresented: $isAdding) { TeenSheet(teen: nil) }
        .sheet(item: $edited) { TeenSheet(teen: $0) }
    }
}

extension TeensScreen where Bottom == EmptyView {
    init() { self.init { EmptyView() } }
}

extension Teen {
    fileprivate var more: String { [age?.name, identity].compactMap(\.self).joined(separator: ", ") }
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
            VStack(alignment: .leading, spacing: 8) {
                Text("Age").font(Look.rowTitle)
                Picker("Age", selection: $age) {
                    Text("Not said").tag(Teen.Age?.none)
                    ForEach(Teen.Age.allCases, id: \.self) { Text($0.name).tag(Teen.Age?.some($0)) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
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
