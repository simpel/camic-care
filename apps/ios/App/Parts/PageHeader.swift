import SwiftUI

/// The top of a screen: what it is, on a colour that goes up behind the bar, over the edge of a table.
struct PageHeader: View {
    let title: String
    var text: String?
    let color: Color
    /// The name of the drawing that stands on the table.
    var object: String?
    /// Or the one that a tool answered with.
    var picture: URL?
    var teenIds: [String] = []
    @Environment(Account.self) private var account
    @Environment(\.dynamicTypeSize) private var textSize

    var body: some View {
        VStack(spacing: 0) {
            HStack(alignment: .bottom, spacing: 12) {
                VStack(alignment: .leading, spacing: 6) {
                    if !about.isEmpty {
                        HStack(spacing: 8) {
                            TeenTags(ids: teenIds)
                            Text(about).font(.subheadline)
                        }
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel("About \(about)")
                    }
                    Text(title).font(Look.title).accessibilityAddTraits(.isHeader)
                    if let text { Text(text) }
                }
                .padding(.bottom, 20)
                Spacer(minLength: 0)
                // Large text needs the whole width.
                if !textSize.isAccessibilitySize {
                    if let object { Drawing(name: object, size: 88) } else { Drawing(url: picture, size: 88) }
                }
            }
            .padding(.horizontal, Look.margin)
            Table()
        }
        .padding(.top, 4)
        .frame(maxWidth: .infinity, alignment: .leading)
        // Far enough up to fill the space behind the bar, and what shows when the screen is pulled down.
        .background { color.padding(.top, -1000) }
    }

    private var about: String {
        guard account.teens.count > 1 else { return "" }
        return account.teens.filter { teenIds.contains($0.id) }.map(\.nickname).formatted()
    }
}

private struct Table: View {
    var body: some View {
        VStack(spacing: 0) {
            Look.text.frame(height: 2)
            Look.table.frame(height: 8)
            Look.text.frame(height: 2)
            Look.tableSide.frame(height: 14)
        }
        .accessibilityHidden(true)
    }
}
