const features = [
  {
    title: "MCP Native",
    body: "Built on the Model Context Protocol standard. Works with Claude, Cursor, and any MCP-compatible AI client.",
  },
  {
    title: "Extensible API",
    body: "Tools are defined once in the API catalogue and exposed to any connection client — MCP today, more tomorrow.",
  },
  {
    title: "TypeScript First",
    body: "Fully typed end-to-end. Shared types between API and MCP mean zero runtime surprises.",
  },
];

export function App() {
  return (
    <div className="min-h-screen bg-white font-sans">
      <header className="border-b border-gray-100 px-6 py-4">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <span className="text-xl font-bold text-gray-900">therapy</span>
          <a
            href="https://modelcontextprotocol.io"
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-gray-500 hover:text-gray-800"
          >
            What is MCP?
          </a>
        </div>
      </header>

      <main>
        <section className="px-6 py-24 text-center">
          <div className="mx-auto max-w-2xl">
            <span className="inline-block rounded-full bg-brand-50 px-4 py-1 text-sm font-medium text-brand-600 mb-6">
              Model Context Protocol
            </span>
            <h1 className="text-5xl font-bold text-gray-900 tracking-tight mb-6">
              Give your AI the tools it needs.
            </h1>
            <p className="text-xl text-gray-500 mb-10">
              Therapy is an MCP server that connects AI assistants to a curated
              catalogue of real-world tools — extensible, typed, and
              production-ready.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <a
                href="#get-started"
                className="rounded-lg bg-brand-500 px-6 py-3 text-white font-semibold hover:bg-brand-600 transition-colors"
              >
                Get Started
              </a>
              <a
                href="https://github.com/simpel/therapy"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg border border-gray-200 px-6 py-3 text-gray-700 font-semibold hover:bg-gray-50 transition-colors"
              >
                View on GitHub
              </a>
            </div>
          </div>
        </section>

        <section className="px-6 pb-24">
          <div className="mx-auto max-w-5xl grid gap-8 sm:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="rounded-2xl border border-gray-100 p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-2">{f.title}</h3>
                <p className="text-gray-500 text-sm leading-relaxed">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="get-started" className="bg-gray-50 px-6 py-24">
          <div className="mx-auto max-w-2xl">
            <div className="text-center mb-12">
              <h2 className="text-3xl font-bold text-gray-900 mb-4">Connect to Claude Desktop</h2>
              <p className="text-gray-500">
                Three steps to give Claude access to your tool catalogue.
              </p>
            </div>

            <ol className="space-y-8">
              <li className="flex gap-4">
                <span className="flex-shrink-0 w-8 h-8 rounded-full bg-brand-500 text-white flex items-center justify-center text-sm font-bold">1</span>
                <div className="flex-1 pt-1">
                  <p className="font-semibold text-gray-900 mb-2">Start the API</p>
                  <pre className="bg-gray-900 text-green-400 rounded-xl p-4 text-sm overflow-x-auto">
                    <code>{`pnpm install
pnpm --filter @therapy/api dev`}</code>
                  </pre>
                </div>
              </li>

              <li className="flex gap-4">
                <span className="flex-shrink-0 w-8 h-8 rounded-full bg-brand-500 text-white flex items-center justify-center text-sm font-bold">2</span>
                <div className="flex-1 pt-1">
                  <p className="font-semibold text-gray-900 mb-2">Build the MCP server</p>
                  <pre className="bg-gray-900 text-green-400 rounded-xl p-4 text-sm overflow-x-auto">
                    <code>{`pnpm --filter @therapy/mcp build`}</code>
                  </pre>
                </div>
              </li>

              <li className="flex gap-4">
                <span className="flex-shrink-0 w-8 h-8 rounded-full bg-brand-500 text-white flex items-center justify-center text-sm font-bold">3</span>
                <div className="flex-1 pt-1">
                  <p className="font-semibold text-gray-900 mb-2">
                    Add to{" "}
                    <code className="text-sm bg-gray-100 px-1.5 py-0.5 rounded">claude_desktop_config.json</code>
                  </p>
                  <pre className="bg-gray-900 text-green-400 rounded-xl p-4 text-sm overflow-x-auto">
                    <code>{`{
  "mcpServers": {
    "therapy": {
      "command": "node",
      "args": ["/path/to/therapy/apps/mcp/dist/index.js"],
      "env": {
        "API_BASE_URL": "http://localhost:3001"
      }
    }
  }
}`}</code>
                  </pre>
                  <p className="mt-2 text-sm text-gray-400">
                    Config location: <code className="bg-gray-100 px-1 rounded">~/Library/Application Support/Claude/claude_desktop_config.json</code> on macOS
                  </p>
                </div>
              </li>
            </ol>

            <p className="mt-10 text-center text-sm text-gray-400">
              Restart Claude Desktop and the <strong className="text-gray-600">hello-world</strong> tool will appear in the tool picker.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-gray-100 px-6 py-8 text-center text-sm text-gray-400">
        Built with the Model Context Protocol
      </footer>
    </div>
  );
}
