import SwiftUI

/// The last six weeks, oldest first: above the line what happened, below it what the parent tried. Tap one to read it.
struct Timeline: View {
    @State private var chosen: String?
    private let moments: [Moment]
    @ScaledMetric(relativeTo: .subheadline) private var size = 44

    /// Takes them newest first.
    init(moments: [Moment]) {
        let start = Calendar.current.date(byAdding: .weekOfYear, value: -6, to: .now) ?? .now
        self.moments = moments.filter { ($0.day ?? .distantPast) >= start }.reversed()
    }

    var body: some View {
        if let shown = moments.first(where: { $0.id == chosen }) ?? moments.last {
            VStack(alignment: .leading, spacing: 14) {
                Text("Your last six weeks").font(Look.subtitle).accessibilityAddTraits(.isHeader)
                ScrollView(.horizontal) {
                    HStack(alignment: .top, spacing: 0) {
                        ForEach(moments) { moment in
                            Button { chosen = moment.id } label: { mark(moment, isShown: moment.id == shown.id) }
                                .accessibilityLabel("\(moment.shortDay): \(moment.title)")
                                .accessibilityAddTraits(moment.id == shown.id ? .isSelected : [])
                        }
                    }
                }
                .scrollIndicators(.hidden)
                .defaultScrollAnchor(.trailing)
                Text("Above the line is what happened, below it what you tried. A red dot felt very strong to you.").font(.footnote).foregroundStyle(Look.quietText)
                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 8) {
                        TeenTags(ids: shown.teenIds)
                        Text(shown.strength == 2 ? "\(shown.shortDay), felt very strong to you" : shown.shortDay).font(.subheadline).foregroundStyle(Look.quietText)
                    }
                    Text(shown.title).font(Look.rowTitle)
                    if let text = shown.followUp?.happened ?? shown.otherAngle { Text(text) }
                    NavigationLink("Open this moment", value: Place.moment(shown)).fontWeight(.medium).linkStyle()
                }
                .card(Look.background)
                NavigationLink(value: Place.chat(.open(.lookBack))) { Text("Look back with me").softLabel() }
            }
            .card()
        }
    }

    private func mark(_ moment: Moment, isShown: Bool) -> some View {
        VStack(spacing: 6) {
            Text(moment.day?.formatted(moment.picture == nil ? Date.FormatStyle().month(.abbreviated) : Date.FormatStyle().day().month(.abbreviated)) ?? "").font(.caption).foregroundStyle(Look.quietText)
            Group {
                if let picture = moment.picture { Drawing(url: picture, size: size - 8) } else { Text(moment.day?.formatted(.dateTime.day()) ?? "").font(.headline).foregroundStyle(Look.text) }
            }
                .frame(width: size, height: size)
                .background(isShown ? Look.yellow : Look.blue, in: .rect(cornerRadius: 12))
            ZStack {
                Look.text.frame(height: 2)
                Circle().fill(moment.strength == 2 ? Look.main : Look.card).stroke(Look.text, lineWidth: 1.5).frame(width: 12)
            }
            .frame(height: 14)
            Image(systemName: "checkmark")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Look.text)
                .frame(width: size, height: size)
                .background(Look.paleYellow, in: .circle)
                .opacity(moment.followUp == nil ? 0 : 1)
        }
        .frame(width: size + 14)
        .contentShape(.rect)
    }
}
