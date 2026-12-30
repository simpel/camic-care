import SwiftUI

/// A small drawn object next to something the parent wrote. Decoration only, so VoiceOver skips it. Never on a screen
/// with help.
struct Drawing: View {
    private let url: URL?
    private let size: CGFloat

    /// One of our own: a file in packages/core/src/pictures/drawn/things.
    init(name: String, size: CGFloat) {
        url = Self.file("things", name)
        self.size = size
    }

    /// One that a tool answered with.
    init(url: URL?, size: CGFloat) {
        self.url = url
        self.size = size
    }

    var body: some View {
        if let url { Self.image(url).scaledToFit().frame(width: size, height: size).accessibilityHidden(true) }
    }

    /// From the app itself when the drawing comes with it, so that it shows at once and without a connection.
    @ViewBuilder static func image(_ url: URL) -> some View {
        let kind = url.deletingLastPathComponent().lastPathComponent
        let ours = url.isFileURL ? url : file(kind, url.lastPathComponent)
        if let ours, let image = UIImage(contentsOfFile: ours.path(percentEncoded: false)) {
            Image(uiImage: image).resizable()
        } else {
            AsyncImage(url: url) { $0.resizable() } placeholder: { Color.clear }
        }
    }

    /// One of our own places: a file in drawn/scenes.
    static func scene(_ name: String) -> URL? { file("scenes", name) }

    private static func file(_ kind: String, _ name: String) -> URL? {
        Bundle.main.url(forResource: name, withExtension: "png", subdirectory: "drawn/\(kind)")
    }
}

/// The top of Home: what the parent has in focus right now, on a drawing of where it happens. It reaches up behind the
/// bar, so it needs to know how high that is.
struct HomeHeader: View {
    let header: HomeFeed.Header
    let barHeight: CGFloat
    @Environment(\.dynamicTypeSize) private var textSize

    var body: some View {
        // Large text needs the whole width, and would cover the drawing.
        let picture = textSize.isAccessibilitySize ? nil : header.picture
        VStack(alignment: .leading, spacing: 10) {
            Text(header.title).font(Look.title).accessibilityAddTraits(.isHeader)
            Text(header.text)
        }
        .frame(maxWidth: picture == nil ? .infinity : 250, alignment: .leading)
        .padding(.horizontal, Look.margin)
        .padding(.top, 4)
        .padding(.bottom, picture == nil ? 0 : 130)
        .frame(maxWidth: .infinity, minHeight: picture == nil ? 0 : 280, alignment: .topLeading)
        .foregroundStyle(picture != nil && header.isDark ? .white : Look.text)
        .background(alignment: .bottom) {
            if let picture {
                Backdrop(picture: picture, barHeight: barHeight)
            }
        }
    }
}

/// A place, filling what it lies behind and the space up behind the bar.
struct Backdrop: View {
    let picture: URL
    let barHeight: CGFloat

    var body: some View {
        Color.clear
            .overlay(alignment: .bottom) { Drawing.image(picture).scaledToFill() }
            .clipped()
            .padding(.top, -barHeight)
            .accessibilityHidden(true)
    }
}
