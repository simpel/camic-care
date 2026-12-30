import SwiftUI

struct WelcomeScreen: View {
    @State private var isAdult = false

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 12) {
                Symbol().frame(height: 300).frame(maxWidth: .infinity)
                Text("See what's behind your teen's behaviour").font(Look.title).accessibilityAddTraits(.isHeader)
                Text("Talk through a moment that stayed with you, and leave with a new angle and one small step.")
            }
            .page {
                Toggle("I'm a parent or carer, and I'm 18 or older", isOn: $isAdult).card()
                NavigationLink {
                    EmailScreen()
                } label: {
                    Text("Continue with email").mainLabel()
                }
                .buttonStyle(.plain)
                .disabled(!isAdult)
                #if DEBUG
                    DevPeopleButton()
                #endif
            }
            .navigationTitle("Camic Care")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { GetHelpButton() }
        }
    }
}
