import SwiftUI

/// Every colour, font and size the app shares. Change the look here and nowhere else. Why it looks like this: DESIGN.md.
enum Look {
    static let background = Color.white
    /// What the parent has written, and what belongs together.
    static let card = Color(hex: 0xF4F4F5)
    static let text = Color(hex: 0x111113)
    static let quietText = Color(hex: 0x5E5E63)
    static let line = Color(hex: 0xE4E4E7)
    /// The edge of something you can tap or write in.
    static let edge = Color(hex: 0x8A8A90)
    /// The only colour. For the emergency number, and for deleting for good.
    static let danger = Color(hex: 0xC4281C)

    static let margin: CGFloat = 24
    static let radius: CGFloat = 20

    static func heading(_ size: CGFloat, _ style: Font.TextStyle) -> Font {
        .custom("FamiljenGroteskRoman-SemiBold", size: size, relativeTo: style)
    }
    static let title = heading(34, .largeTitle)
    static let subtitle = heading(20, .title3)
    static let rowTitle = heading(17, .headline)
}

extension Color {
    fileprivate init(hex: UInt32) {
        self.init(red: Double(hex >> 16 & 0xFF) / 255, green: Double(hex >> 8 & 0xFF) / 255, blue: Double(hex & 0xFF) / 255)
    }
}
