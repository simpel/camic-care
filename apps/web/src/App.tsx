const features = [
  {
    title: "MCP Native",
    body: "Built on the Model Context Protocol standard. Works with Claude, ChatGPT, Copilot, Cursor, and any MCP-compatible client.",
  },
  {
    title: "Extensible API",
    body: "Tools are defined once in the API catalogue and exposed to any connection client — MCP, Custom GPT Actions, and more.",
  },
  {
    title: "TypeScript First",
    body: "Fully typed end-to-end. Shared types between API and all clients mean zero runtime surprises.",
  },
];

type Platform = {
  id: string;
  name: string;
  badge: string;
  description: string;
  steps: { label: string; code: string; note?: string }[];
};

const platforms: Platform[] = [
  {
    id: "remote-mcp",
    name: "Remote MCP",
    badge: "Claude.ai · ChatGPT · Copilot · Cursor · Windsurf",
    description:
      "One HTTP endpoint works with any MCP-compatible AI app. Deploy the MCP remote server and share the URL — no local install needed for your users.",
    steps: [
      {
        label: "Start the API + MCP remote server",
        code: `pnpm --filter @therapy/api dev
pnpm --filter @therapy/mcp-remote dev`,
      },
      {
        label: "Connect in your AI app",
        code: `# Claude.ai → Settings → MCP Servers → Add
# ChatGPT  → Settings → MCP Servers → Add
# Copilot  → .vscode/mcp.json:

{
  "servers": {
    "therapy": {
      "type": "http",
      "url": "http://localhost:3002/mcp"
    }
  }
}

# Cursor / Windsurf → Settings → MCP → Add Server
# URL: http://localhost:3002/mcp`,
      },
    ],
  },
  {
    id: "chatgpt-gpt",
    name: "ChatGPT Custom GPT",
    badge: "chat.openai.com",
    description:
      "Create a Custom GPT that uses the therapy tool catalogue as an Action. No MCP support required — works directly with the OpenAPI spec.",
    steps: [
      {
        label: "Start the API",
        code: `pnpm --filter @therapy/api dev`,
      },
      {
        label: "Create a Custom GPT → Configure → Add Action",
        code: `# Schema URL (import from URL):
http://localhost:3001/openapi.json

# For production, replace with your deployed API URL.`,
        note: "ChatGPT will import the spec and make your tools available in the GPT.",
      },
    ],
  },
  {
    id: "claude-desktop",
    name: "Claude Desktop",
    badge: "Local install",
    description:
      "Run the MCP server as a local process. Claude Desktop launches it automatically and communicates via stdio.",
    steps: [
      {
        label: "Build the MCP server + start the API",
        code: `pnpm --filter @therapy/mcp build
pnpm --filter @therapy/api dev`,
      },
      {
        label: "Edit claude_desktop_config.json",
        code: `{
  "mcpServers": {
    "therapy": {
      "command": "node",
      "args": ["/absolute/path/to/therapy/apps/mcp/dist/index.js"],
      "env": { "API_BASE_URL": "http://localhost:3001" }
    }
  }
}`,
        note: 'macOS: ~/Library/Application Support/Claude/claude_desktop_config.json',
      },
    ],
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
        {/* Hero */}
        <section className="px-6 py-24 text-center">
          <div className="mx-auto max-w-2xl">
            <span className="inline-block rounded-full bg-brand-50 px-4 py-1 text-sm font-medium text-brand-600 mb-6">
              Model Context Protocol
            </span>
            <h1 className="text-5xl font-bold text-gray-900 tracking-tight mb-6">
              Give your AI the tools it needs.
            </h1>
            <p className="text-xl text-gray-500 mb-10">
              Therapy is a tool catalogue that connects AI assistants to real-world
              capabilities — across Claude, ChatGPT, Copilot, Cursor, and more.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <a
                href="#connect"
                className="rounded-lg bg-brand-500 px-6 py-3 text-white font-semibold hover:bg-brand-600 transition-colors"
              >
                Connect your AI app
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

        {/* Features */}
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

        {/* Connect */}
        <section id="connect" className="bg-gray-50 px-6 py-24">
          <div className="mx-auto max-w-4xl">
            <div className="text-center mb-14">
              <h2 className="text-3xl font-bold text-gray-900 mb-4">
                Connect your AI app
              </h2>
              <p className="text-gray-500 max-w-xl mx-auto">
                Three integration paths depending on your AI app.
              </p>
            </div>

            <div className="space-y-8">
              {platforms.map((platform) => (
                <div key={platform.id} className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                  <div className="px-6 pt-6 pb-4">
                    <div className="flex items-center gap-3 mb-1">
                      <h3 className="text-lg font-semibold text-gray-900">
                        {platform.name}
                      </h3>
                      <span className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">
                        {platform.badge}
                      </span>
                    </div>
                    <p className="text-sm text-gray-500">{platform.description}</p>
                  </div>

                  <div className="px-6 pb-6 space-y-4">
                    {platform.steps.map((step, i) => (
                      <div key={i} className="flex gap-4">
                        <span className="flex-shrink-0 mt-0.5 w-6 h-6 rounded-full bg-brand-500 text-white flex items-center justify-center text-xs font-bold">
                          {i + 1}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-700 mb-2">
                            {step.label}
                          </p>
                          <pre className="bg-gray-900 text-green-400 rounded-xl p-4 text-xs overflow-x-auto">
                            <code>{step.code}</code>
                          </pre>
                          {step.note && (
                            <p className="mt-2 text-xs text-gray-400">{step.note}</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-gray-100 px-6 py-8 text-center text-sm text-gray-400">
        Built with the Model Context Protocol
      </footer>
    </div>
  );
}
