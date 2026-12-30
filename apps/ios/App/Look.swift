import SwiftUI

/// Every colour, font and size the app shares. Change the look here and nowhere else.
enum Look {
    static let background = Color(hex: 0xFBF3F0)
    static let card = Color.white
    static let text = Color(hex: 0x2B1C20)
    static let quietText = Color(hex: 0x6D565A)
    /// What the parent has written.
    static let mine = Color(hex: 0xFFE3A6)
    static let yellow = Color(hex: 0xFFD77A)
    static let night = Color(hex: 0x28465A)
    /// Links, selection and progress.
    static let tint = Color(hex: 0x2F5D62)
    /// Only for the one main button on a screen.
    static let main = Color(hex: 0xD5361C)
    static let line = Color(hex: 0xE6D3CD)
    /// The edge of something you can tap or write in.
    static let edge = Color(hex: 0xA08580)
    /// Every other button, and what is not chosen.
    static let soft = Color(hex: 0xF0DED8)
    static let blue = Color(hex: 0xBCD8E6)
    static let salmon = Color(hex: 0xF0A996)
    static let mint = Color(hex: 0xBFD9D3)
    static let paleSalmon = Color(hex: 0xF6CFBF)
    static let paleYellow = Color(hex: 0xFFE7AD)
    /// The table that things stand on, its top and its side.
    static let table = Color(hex: 0xB9714F)
    static let tableSide = Color(hex: 0x7A3F35)
    /// One for each teen, in the order they are added.
    static let teens = [0xFFD77A, 0xBFD9D3, 0xF6B9A6, 0xBCD3F0, 0xDCC8E6].map { Color(hex: $0) }

    static let margin: CGFloat = 20
    static let radius: CGFloat = 20

    static func heading(_ size: CGFloat, _ style: Font.TextStyle) -> Font {
        .custom("FamiljenGroteskRoman-SemiBold", size: size, relativeTo: style)
    }
    static let bigTitle = heading(34, .largeTitle)
    static let title = heading(28, .title)
    static let subtitle = heading(20, .title3)
    static let rowTitle = heading(17, .headline)
}

extension Color {
    fileprivate init(hex: UInt32) {
        self.init(red: Double(hex >> 16 & 0xFF) / 255, green: Double(hex >> 8 & 0xFF) / 255, blue: Double(hex & 0xFF) / 255)
    }
}
