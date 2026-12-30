import SwiftUI

/// Who something is about. With one teen there is nothing to tell apart, so nothing is shown.
struct TeenTags: View {
    let ids: [String]
    var isOnYellow = false
    @Environment(Account.self) private var account

    var body: some View {
        let teens = account.teens.filter { ids.contains($0.id) }
        if account.teens.count > 1, !teens.isEmpty {
            HStack(spacing: -6) { ForEach(teens) { TeenMark(teen: $0, isOnYellow: isOnYellow) } }
                .accessibilityElement()
                .accessibilityLabel("About \(teens.map(\.nickname).formatted())")
        }
    }
}

struct TeenMark: View {
    let teen: Teen
    /// White, since the first colour is yellow too.
    var isOnYellow = false
    var size: CGFloat = 28
    @ScaledMetric(relativeTo: .subheadline) private var scale = 1.0

    var body: some View {
        Text(teen.nickname.prefix(1).uppercased())
            .font(size > 40 ? .title2.weight(.semibold) : .subheadline.weight(.semibold))
            .foregroundStyle(Look.text)
            .frame(width: size * scale, height: size * scale)
            .background(isOnYellow ? Look.card : Look.teens[teen.color % Look.teens.count], in: .circle)
            .overlay { Circle().stroke(Look.text, lineWidth: 1.5) }
            .accessibilityHidden(true)
    }
}

/// One or several of them, when something new is written.
struct TeenChoice: View {
    @Binding var chosen: Set<String>
    @Environment(Account.self) private var account

    var body: some View {
        Chips {
            Text("Who is it about?").font(.subheadline).foregroundStyle(Look.quietText)
            ForEach(account.teens) { teen in
                Chip(teen: teen, isOn: chosen.contains(teen.id)) { chosen.formSymmetricDifference([teen.id]) }
            }
        }
    }
}

/// All of them, or only one, in a list.
struct TeenFilter: View {
    @Binding var only: String?
    @Environment(Account.self) private var account

    var body: some View {
        if account.teens.count > 1 {
            Chips {
                Chip(teen: nil, isOn: only == nil) { only = nil }
                ForEach(account.teens) { teen in Chip(teen: teen, isOn: only == teen.id) { only = teen.id } }
            }
        }
    }
}

private struct Chips<Content: View>: View {
    @ViewBuilder let content: Content

    var body: some View {
        ScrollView(.horizontal) { HStack(spacing: 8) { content } }
            .scrollIndicators(.hidden)
            .scrollClipDisabled()
    }
}

private struct Chip: View {
    let teen: Teen?
    let isOn: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 6) {
                if let teen { TeenMark(teen: teen) }
                Text(teen?.nickname ?? "All").font(.subheadline.weight(isOn ? .semibold : .regular))
            }
            .padding(.leading, teen == nil ? 16 : 8)
            .padding(.trailing, 16)
            .frame(minHeight: 44)
            .foregroundStyle(Look.text)
            .background(Look.card, in: .capsule)
            .overlay { Capsule().stroke(isOn ? Look.tint : Look.line, lineWidth: isOn ? 2 : 1) }
        }
        .accessibilityAddTraits(isOn ? .isSelected : [])
    }
}
