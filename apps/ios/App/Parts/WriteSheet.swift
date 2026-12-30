import SwiftUI

/// Something short to fill in and save. Help that comes back is shown here, before anything else.
struct WriteSheet<Content: View>: View {
    let title: String
    let action: String
    let canSave: Bool
    let save: () async throws -> Account.Saved
    @ViewBuilder let content: Content
    @Environment(\.dismiss) private var dismiss
    @State private var help: Help?
    @State private var problem: String?

    var body: some View {
        NavigationStack {
            Group {
                if let help {
                    HelpText(help: help).page()
                } else {
                    VStack(alignment: .leading, spacing: 22) {
                        content
                        Problem(text: problem)
                    }
                    .page { MainButton(action, action: send).disabled(!canSave) }
                }
            }
            .navigationTitle(help == nil ? title : "")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Close", systemImage: "xmark") { dismiss() } }
                ToolbarItem(placement: .primaryAction) { GetHelpButton() }
            }
        }
    }

    private func send() async {
        problem = nil
        do {
            help = try await save().help
            if help == nil { dismiss() }
        } catch {
            problem = reason(error)
        }
    }
}

struct WriteField: View {
    let label: String
    var note: String?
    @Binding var text: String
    let limit: Int

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(label).font(Look.rowTitle)
            TextField(label, text: $text, prompt: Text(""), axis: .vertical)
                .lineLimit(1...4)
                .padding(14)
                .background(Look.card, in: .rect(cornerRadius: 14))
                .overlay { RoundedRectangle(cornerRadius: 14).stroke(Look.edge) }
                .onChange(of: text) { _, new in if new.count > limit { text = String(new.prefix(limit)) } }
            if let note { Text(note).font(.footnote).foregroundStyle(Look.quietText) }
        }
    }
}
