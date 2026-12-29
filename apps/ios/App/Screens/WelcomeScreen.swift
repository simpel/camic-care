import SwiftUI

struct WelcomeScreen: View {
    @State private var isAdult = false

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 12) {
                Discs().frame(height: 220).frame(maxWidth: .infinity)
                Text("See what's behind your teen's behaviour").font(Look.title).accessibilityAddTraits(.isHeader)
                Text("Talk through a moment that stayed with you, and leave with a new angle and one small step.")
            }
            .page {
                Toggle("I'm a parent or carer, and I'm 18 or older", isOn: $isAdult).card()
                NavigationLink {
                    EmailScreen()
                } label: {
                    Text("Continue with email").font(.headline).frame(maxWidth: .infinity, minHeight: 34)
                }
                .buttonStyle(.borderedProminent)
                .buttonBorderShape(.capsule)
                .tint(Look.main)
                .disabled(!isAdult)
            }
            .navigationTitle("Camic Care")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { GetHelpButton() }
        }
    }
}

/// The two discs of the Camic symbol. They hold the place of a drawing until the look is settled.
private struct Discs: View {
    var body: some View {
        ZStack {
            Circle().fill(Look.night).frame(width: 120).offset(x: -58, y: 44)
            Circle().fill(Look.yellow).stroke(Look.background, lineWidth: 6).frame(width: 164).offset(x: 24, y: -16)
        }
        .accessibilityHidden(true)
    }
}
