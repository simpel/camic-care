import MCP
import SwiftUI

/// What the parent would like help with. Comes before the first chat, and is under You after that.
struct HopesScreen: View {
    let isFirst: Bool
    let next: () -> Void
    @Environment(Account.self) private var account
    @State private var chosen: [Profile.Hope] = []
    @State private var note = ""
    @State private var help: Help?
    @State private var problem: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            VStack(spacing: 0) {
                ForEach(Profile.Hope.allCases, id: \.self) { hope in
                    let isOn = chosen.contains(hope)
                    Button {
                        if isOn { chosen.removeAll { $0 == hope } } else { chosen.append(hope) }
                    } label: {
                        HStack {
                            Text(hope.name).multilineTextAlignment(.leading)
                            Spacer()
                            Image(systemName: isOn ? "checkmark.circle.fill" : "circle").font(.title2).foregroundStyle(isOn ? Look.tint : Look.edge).accessibilityHidden(true)
                        }
                        .foregroundStyle(Look.text)
                        .frame(minHeight: 50)
                        .contentShape(.rect)
                    }
                    .accessibilityAddTraits(isOn ? .isSelected : [])
                    Divider().overlay(Look.line)
                }
                TextField("Something else, in your words", text: $note, axis: .vertical)
                    .lineLimit(1...4)
                    .padding(.vertical, 14)
                    .onChange(of: note) { _, new in if new.count > 200 { note = String(new.prefix(200)) } }
            }
            .padding(.horizontal, 16)
            .background(Look.card, in: .rect(cornerRadius: Look.radius))
            Problem(text: problem)
        }
        .page(PageHeader(title: "What would you like help with?", text: "Pick as many as fit. Change them at any time.", color: Look.salmon, object: "plate")) {
            MainButton(isFirst ? "Continue" : "Save", action: save)
            if isFirst { Button("Skip for now", action: next).linkStyle() }
        }
        .toolbar { GetHelpButton() }
        .onAppear {
            chosen = account.profile?.hopes ?? []
            note = account.profile?.hopeNote ?? ""
        }
        .sheet(item: $help) { found in
            NavigationStack {
                HelpText(help: found).page().toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close", systemImage: "xmark") { help = nil } } }
            }
        }
    }

    private func save() async {
        problem = nil
        let note = note.trimmingCharacters(in: .whitespacesAndNewlines)
        do {
            help = try await account.prefer(["hopes": .array(chosen.map { .string($0.rawValue) }), "hopeNote": note.isEmpty ? .null : .string(note)])
            if help == nil { next() }
        } catch {
            problem = reason(error)
        }
    }
}

/// How Camic talks with the parent. The checks for danger stay the same whatever they choose.
struct VoiceScreen: View {
    let isFirst: Bool
    /// True when they want to start talking.
    let next: (Bool) -> Void
    @Environment(Account.self) private var account
    @State private var tone = Profile.Tone.gentle
    @State private var startsWith = Profile.StartsWith.listening
    @State private var questions = Profile.Questions.few
    @State private var problem: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 24) {
            Choice(title: "Tone", options: Profile.Tone.allCases, name: \.name, chosen: $tone)
            Choice(title: "When something is hard, start with", options: Profile.StartsWith.allCases, name: \.name, chosen: $startsWith)
            Choice(title: "Questions", options: Profile.Questions.allCases, name: \.name, chosen: $questions)
            Problem(text: problem)
        }
        .page(PageHeader(title: "How should Camic talk with you?", text: "Safety checks are the same for everyone.", color: Look.blue, object: "sofa")) {
            MainButton(isFirst ? "Start talking" : "Save") {
                do {
                    _ = try await account.prefer(["tone": .string(tone.rawValue), "startsWith": .string(startsWith.rawValue), "questions": .string(questions.rawValue)])
                    next(true)
                } catch {
                    problem = reason(error)
                }
            }
            if isFirst { Button("Skip for now") { next(false) }.linkStyle() }
        }
        .toolbar { GetHelpButton() }
        .onAppear {
            guard let profile = account.profile else { return }
            (tone, startsWith, questions) = (profile.tone, profile.startsWith, profile.questions)
        }
    }
}

/// Two or three words side by side, one of them chosen. Under each other when the text is large.
struct Choice<Option: Hashable>: View {
    let title: String
    let options: [Option]
    let name: (Option) -> String
    @Binding var chosen: Option
    @Environment(\.dynamicTypeSize) private var textSize

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title).font(.subheadline.weight(.semibold)).foregroundStyle(Look.quietText).padding(.horizontal, 16).accessibilityAddTraits(.isHeader)
            let layout = textSize.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: 0)) : AnyLayout(HStackLayout(spacing: 0))
            layout {
                ForEach(options, id: \.self) { option in
                    let isOn = option == chosen
                    Button { chosen = option } label: {
                        Text(name(option))
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(Look.text)
                            .frame(maxWidth: .infinity, minHeight: 40)
                            .background(isOn ? Look.card : .clear, in: .rect(cornerRadius: 20))
                            .contentShape(.rect)
                    }
                    .accessibilityAddTraits(isOn ? .isSelected : [])
                }
            }
            .padding(3)
            .background(Look.soft, in: .rect(cornerRadius: 23))
        }
    }
}
