import SwiftUI

/// Help with one kind of danger. Every word comes from Help, written by people. No drawings here.
struct HelpText: View {
    let help: Help

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text(help.title).font(Look.title).accessibilityAddTraits(.isHeader)
            EmergencyCall(text: help.emergency)
            ForEach(help.body, id: \.self) { Text($0) }
            ForEach(help.lines) { LineCard(line: $0) }
            if let moreLines = help.moreLines {
                Link("Find a help line in your country", destination: moreLines).frame(minHeight: 44)
            }
        }
        .foregroundStyle(Look.text)
        .tint(Look.tint)
    }
}

struct EmergencyCall: View {
    let text: String

    var body: some View {
        if let url = phoneLink(text) {
            Link(destination: url) {
                Label(text, systemImage: "phone.fill")
                    .font(.headline)
                    .frame(maxWidth: .infinity, minHeight: 34)
            }
            .buttonStyle(.borderedProminent)
            .buttonBorderShape(.capsule)
            .tint(Look.main)
        } else {
            Text(text).font(.headline)
        }
    }
}

private struct LineCard: View {
    let line: Help.Line

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(line.name).font(Look.rowTitle)
            Text(line.forWhom).font(.subheadline)
            if let hours = line.hours { Text(hours).font(.subheadline).foregroundStyle(Look.quietText) }
            if let text = line.text { Text(text).font(.subheadline) }
            HStack(spacing: 24) {
                if let url = phoneLink(line.phone) {
                    Link(destination: url) { Label(line.phone, systemImage: "phone") }
                        .accessibilityLabel("Call \(line.name), \(line.phone)")
                }
                Link("Website", destination: line.url).accessibilityLabel("Website of \(line.name)")
            }
            .font(.body.weight(.medium))
            .frame(minHeight: 44)
        }
        .card()
    }
}

private func phoneLink(_ text: String) -> URL? {
    let digits = text.filter(\.isNumber)
    return digits.isEmpty ? nil : URL(string: "tel:\(digits)")
}
