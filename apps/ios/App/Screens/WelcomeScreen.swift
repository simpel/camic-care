import SwiftUI

struct WelcomeScreen: View {
    @State private var isAdult = false
    @State private var barHeight: CGFloat = 0

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 12) {
                Text("See what's behind your teen's behaviour").font(Look.title).accessibilityAddTraits(.isHeader)
                Text("Talk through a moment that stayed with you, and leave with a new angle and one small step.")
            }
            .page(door) {
                Toggle("I'm a parent or carer, and I'm 18 or older", isOn: $isAdult).card()
                NavigationLink {
                    EmailScreen()
                } label: {
                    Text("Continue with email").mainLabel()
                }
                .mainStyle()
                .disabled(!isAdult)
                #if DEBUG
                    DevPeopleButton()
                #endif
            }
            .onGeometryChange(for: CGFloat.self) { $0.safeAreaInsets.top } action: { barHeight = $0 }
            .toolbar {
                ToolbarItem(placement: .topBarLeading) { Text("Camic Care").font(Look.subtitle).foregroundStyle(.white).fixedSize() }.sharedBackgroundVisibility(.hidden)
                ToolbarItem(placement: .topBarTrailing) { GetHelpButton() }
            }
        }
    }

    @ViewBuilder private var door: some View {
        if let picture = Drawing.scene("open-door") { Color.clear.frame(height: 270).background { Backdrop(picture: picture, barHeight: barHeight) } }
    }
}
