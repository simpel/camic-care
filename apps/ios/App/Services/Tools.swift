import Foundation
import MCP

/// Camic's tools, over MCP. Our own app uses the same service as any other client, with a pass that says it is the app.
final class Tools {
    private let api: API
    private let session: String
    private var pass: API.Pass?
    private var client: Task<Client, Error>?

    init(api: API, session: String) {
        self.api = api
        self.session = session
    }

    /// The tool said no, with a reason the parent can read.
    struct Refused: Error { let reason: String }

    func call<Answer: Decodable & Sendable>(_ name: String, _ input: [String: Value] = [:]) async throws -> Outcome<Answer> {
        do {
            // First, so that a session that has ended is seen as just that.
            _ = try await currentPass()
            let result = try await connected().callTool(name: name, arguments: input)
            if result.isError {
                guard case .text(let reason, _, _)? = result.content.first else { throw API.Problem.failed }
                throw Refused(reason: reason)
            }
            guard let content = result.structuredContent else { throw API.Problem.failed }
            return try JSONDecoder().decode(Envelope<Answer>.self, from: JSONEncoder().encode(content)).outcome()
        } catch let refused as Refused {
            throw refused
        } catch {
            // Start over next time, in case it was the connection that broke.
            await disconnect()
            throw error
        }
    }

    func disconnect() async {
        let old = client
        client = nil
        pass = nil
        try? await old?.value.disconnect()
    }

    private func connected() async throws -> Client {
        // Kept as a task, so that two calls at once share one connection.
        let connection = client ?? Task { try await connect() }
        client = connection
        return try await connection.value
    }

    private func connect() async throws -> Client {
        // The service keeps nothing between calls, so there is no stream to hold open.
        let transport = HTTPClientTransport(endpoint: try await currentPass().url, opensStandaloneStream: false) { [weak self] request in
            guard let token = try await self?.currentPass().token else { throw CancellationError() }
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        // An answer can take a while: it is checked for danger first, and then the next question is written.
        let configuration = Client.Configuration(connectTimeout: .seconds(20), requestTimeout: RequestTimeout(.seconds(90)))
        let client = Client(name: "Camic Care", version: "1.0.0", configuration: configuration)
        _ = try await client.connect(transport: transport)
        return client
    }

    private func currentPass() async throws -> API.Pass {
        if let pass, pass.expiresAt.timeIntervalSinceNow > 60 { return pass }
        let new = try await api.pass(for: session)
        pass = new
        return new
    }
}

/// What every tool wraps its answer in (ToolResult in packages/core/src/tool.ts).
nonisolated private struct Envelope<Answer: Decodable & Sendable>: Decodable {
    let status: String
    let data: Answer?
    let help: Help?

    func outcome() throws -> Outcome<Answer> {
        if status == "help", let help { return .stopped(help) }
        guard status == "ok", let data else { throw API.Problem.failed }
        return .ran(data, help: help)
    }
}
