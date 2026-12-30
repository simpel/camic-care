import Foundation

#if canImport(FoundationNetworking)
    import FoundationNetworking
#endif

/// Signing in and out. Everything else goes through Tools.
nonisolated struct API: Sendable {
    let url: URL

    enum Problem: Error { case notSignedIn, wrongCode, tooMany, failed }

    struct Pass: Decodable, Sendable {
        let token: String
        let expiresAt: Date
        let url: URL
    }

    func sendCode(to email: String) async throws {
        _ = try await send("POST", "auth/email-otp/send-verification-otp", body: ["email": email, "type": "sign-in"])
    }

    /// Answers with the session, which the phone keeps.
    func signIn(email: String, code: String) async throws -> String {
        let (_, response) = try await send("POST", "auth/sign-in/email-otp", body: ["email": email, "otp": code])
        guard let session = response.value(forHTTPHeaderField: "set-auth-token") else { throw Problem.failed }
        return session
    }

    /// Lets the app use the tools for 15 minutes.
    func pass(for session: String) async throws -> Pass {
        let (data, _) = try await send("POST", "v1/mcp-token", session: session)
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .custom { decoder in
            let text = try decoder.singleValueContainer().decode(String.self)
            return try Date(text, strategy: Date.ISO8601FormatStyle(includingFractionalSeconds: true))
        }
        return try decoder.decode(Pass.self, from: data)
    }

    func signOut(_ session: String) async throws {
        _ = try await send("POST", "auth/sign-out", session: session)
    }

    func deleteAccount(_ session: String) async throws {
        _ = try await send("DELETE", "v1/account", session: session)
    }

    #if DEBUG
        func devPeople() async throws -> [DevPerson] {
            struct Answer: Decodable { let people: [DevPerson] }
            return try JSONDecoder().decode(Answer.self, from: try await send("GET", "dev/people").0).people
        }

        func devSignIn(as person: DevPerson) async throws -> String {
            let (_, response) = try await send("POST", "dev/sign-in", body: ["email": person.email])
            guard let session = response.value(forHTTPHeaderField: "set-auth-token") else { throw Problem.failed }
            return session
        }
    #endif

    private func send(_ method: String, _ path: String, session: String? = nil, body: [String: String] = [:]) async throws -> (Data, HTTPURLResponse) {
        var request = URLRequest(url: url.appending(path: path))
        request.httpMethod = method
        request.httpShouldHandleCookies = false
        if method == "POST" {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONEncoder().encode(body)
        }
        if let session { request.setValue("Bearer \(session)", forHTTPHeaderField: "Authorization") }
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let response = response as? HTTPURLResponse else { throw Problem.failed }
        switch response.statusCode {
        case 200..<300: return (data, response)
        case 401 where session != nil: throw Problem.notSignedIn
        case 400, 401, 403: throw Problem.wrongCode
        case 429: throw Problem.tooMany
        default: throw Problem.failed
        }
    }
}
