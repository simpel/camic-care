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
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">Quick Start</h2>
            <p className="text-gray-500 mb-8">
              Add Therapy to your MCP client in seconds.
            </p>
            <pre className="bg-gray-900 text-green-400 rounded-xl p-6 text-sm text-left overflow-x-auto">
              <code>{`# Install dependencies
pnpm install

# Start the API
pnpm --filter @therapy/api dev

# In another terminal, test the MCP server
pnpm --filter @therapy/mcp dev`}</code>
            </pre>
          </div>
        </section>
      </main>

      <footer className="border-t border-gray-100 px-6 py-8 text-center text-sm text-gray-400">
        Built with the Model Context Protocol
      </footer>
    </div>
  );
}
