import SwiftUI

/// The top of a screen: what it is, and who it is about when there is more than one teen.
struct PageHeader: View {
    let title: String
    var text: String?
    var teenIds: [String] = []

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title).font(Look.title).accessibilityAddTraits(.isHeader)
            if let text { Text(text).foregroundStyle(Look.quietText) }
            TeenTags(ids: teenIds)
        }
        .padding(.horizontal, Look.margin)
        .padding(.top, 8)
        .padding(.bottom, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// The only picture in the app.
struct Symbol: View {
    var body: some View {
        Image(.symbol).resizable().scaledToFit().accessibilityHidden(true)
    }
}
