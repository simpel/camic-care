import SwiftUI

/// Where a question or a piece of advice comes from, and how sure anyone can be about it.
struct SourceSheet: View {
    let source: Chat.Source
    var title = "Why I'm asking this"
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 14) {
                Text(source.method).font(Look.subtitle).accessibilityAddTraits(.isHeader)
                part("Comes from", source.comesFrom)
                part("Tested on", source.testedOn)
                part("What Camic changed", source.whatCamicChanged)
                part("Reviewed by a clinician", source.reviewedByClinician ? "Yes" : "Not yet")
                Link("Read the source", destination: source.url).fontWeight(.medium).linkStyle()
            }
            .page()
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close", systemImage: "xmark") { dismiss() } } }
        }
        .presentationDetents([.medium, .large])
    }

    private func part(_ title: String, _ text: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.subheadline).foregroundStyle(Look.quietText)
            Text(text)
        }
        .accessibilityElement(children: .combine)
    }
}
