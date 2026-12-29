import SwiftUI

struct EmailScreen: View {
    @Environment(Account.self) private var account
    @State private var email = ""
    @State private var problem: String?
    @State private var isSent = false

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("What's your email?").font(Look.title).accessibilityAddTraits(.isHeader)
            TextField("Email", text: $email, prompt: Text("you@example.com"))
                .textContentType(.emailAddress)
                .keyboardType(.emailAddress)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .submitLabel(.send)
                .onSubmit { Task { await send() } }
                .field()
            Text("No password needed. If you already have an account, the same code signs you in.")
                .font(.subheadline)
                .foregroundStyle(Look.quietText)
            Problem(text: problem)
        }
        .page { MainButton("Send me a code", action: send).disabled(!address.contains("@")) }
        .toolbar { GetHelpButton() }
        .navigationDestination(isPresented: $isSent) { CodeScreen(email: address) }
    }

    private var address: String { email.trimmingCharacters(in: .whitespaces) }

    private func send() async {
        problem = nil
        do {
            try await account.api.sendCode(to: address)
            isSent = true
        } catch API.Problem.wrongCode {
            problem = "That doesn't look like an email address."
        } catch {
            problem = reason(error)
        }
    }
}

struct CodeScreen: View {
    let email: String
    @Environment(Account.self) private var account
    @State private var code = ""
    @State private var note: String?
    @State private var problem: String?
    @FocusState private var isFocused

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Check your email").font(Look.title).accessibilityAddTraits(.isHeader)
            Text("We sent a code with six digits to \(email). It works for ten minutes.")
            TextField("Code", text: $code, prompt: Text("000000"))
                .textContentType(.oneTimeCode)
                .keyboardType(.numberPad)
                .monospacedDigit()
                .focused($isFocused)
                .field()
            Problem(text: problem)
            if let note { Text(note).font(.subheadline).foregroundStyle(Look.quietText) }
            Button("Send a new code") { Task { await sendAgain() } }.frame(minHeight: 44)
        }
        .page { MainButton("Sign in", action: signIn).disabled(code.count != 6) }
        .toolbar { GetHelpButton() }
        .onAppear { isFocused = true }
        .onChange(of: code) { _, new in code = String(new.filter(\.isNumber).prefix(6)) }
    }

    private func signIn() async {
        problem = nil
        do { try await account.signIn(email: email, code: code) } catch { problem = reason(error) }
    }

    private func sendAgain() async {
        problem = nil
        do {
            try await account.api.sendCode(to: email)
            code = ""
            note = "A new code is on its way."
        } catch {
            problem = reason(error)
        }
    }
}

extension View {
    fileprivate func field() -> some View {
        padding(.horizontal, 16)
            .frame(minHeight: 50)
            .background(Look.card, in: .rect(cornerRadius: 25))
            .overlay { RoundedRectangle(cornerRadius: 25).stroke(Look.edge) }
    }
}
