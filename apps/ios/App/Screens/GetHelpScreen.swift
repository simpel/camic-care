import SwiftUI

/// Works without a connection and without an account.
struct GetHelpScreen: View {
    @Environment(Account.self) private var account
    @Environment(\.dismiss) private var dismiss

    private let choices: [(Help.Kind, String, String)] = [
        (.teenAtRisk, "I'm worried about my teen's safety", "Suicide or self-harm"),
        (.eatingDisorder, "I'm worried about how my teen eats", "It could be an eating disorder"),
        (.teenHurt, "I hurt my teen, or I'm afraid I will", "Get help before it happens again"),
        (.writerHurt, "I'm not safe myself", "Someone hurts or frightens you"),
        (.writerAtRisk, "I'm not okay myself", "Someone to talk to, for you"),
    ]

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 14) {
                Text("Get help now").font(Look.bigTitle).accessibilityAddTraits(.isHeader)
                if let emergency = Help.about(.teenAtRisk, in: account.market)?.emergency {
                    EmergencyCall(text: emergency)
                    Text("If anyone is in danger now.").font(.subheadline).foregroundStyle(Look.quietText)
                }
                ForEach(choices, id: \.0) { kind, title, more in
                    NavigationLink(value: kind) {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(title).font(Look.rowTitle)
                                Text(more).font(.subheadline)
                            }
                            .multilineTextAlignment(.leading)
                            Spacer()
                            Image(systemName: "chevron.right").foregroundStyle(Look.edge).accessibilityHidden(true)
                        }
                        .foregroundStyle(Look.text)
                        .card()
                    }
                }
            }
            .page()
            .navigationTitle(account.market?.name ?? "")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Close", systemImage: "xmark") { dismiss() } }
            }
            .navigationDestination(for: Help.Kind.self) { kind in
                if let help = Help.about(kind, in: account.market) { HelpText(help: help).page() }
            }
        }
    }
}
