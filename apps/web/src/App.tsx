const mcpUrl = import.meta.env.VITE_BASE_MCP_URL as string;

type Step = {
  label: string;
  code?: string;
  detail?: string;
};

type Platform = {
  id: string;
  name: string;
  maker: string;
  steps: Step[];
};

const platforms: Platform[] = [
  {
    id: "claude",
    name: "Claude",
    maker: "Anthropic",
    steps: [
      {
        label: "Open Settings",
        detail: "In Claude.ai go to Settings → Integrations → Add integration",
      },
      {
        label: "Paste the server URL",
        code: mcpUrl,
      },
      {
        label: "Start chatting",
        detail: "Therapy tools are now available in your conversations.",
      },
    ],
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    maker: "OpenAI",
    steps: [
      {
        label: "Open Settings",
        detail: "In ChatGPT go to Settings → Connections → Connect apps",
      },
      {
        label: "Paste the server URL",
        code: mcpUrl,
      },
      {
        label: "Start chatting",
        detail: "Therapy tools will be available in supported models.",
      },
    ],
  },
  {
    id: "copilot",
    name: "Microsoft Copilot",
    maker: "Microsoft",
    steps: [
      {
        label: "Add .vscode/mcp.json to your project",
        code: `{
  "servers": {
    "therapy": {
      "type": "http",
      "url": "${mcpUrl}"
    }
  }
}`,
      },
      {
        label: "Reload VS Code",
        detail: "Cmd+Shift+P → Reload Window",
      },
      {
        label: "Open Copilot Chat",
        detail: "Switch to Agent mode — therapy tools will be available.",
      },
    ],
  },
];

export function App() {
  return (
    <div className="min-h-screen bg-white font-sans">
      <header className="px-6 pt-16 pb-14 text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-gray-900 mb-3">
          therapy
        </h1>
        <p className="text-base text-gray-500 max-w-xs mx-auto leading-relaxed">
          A tool catalogue that gives your AI assistant access to real-world
          capabilities.
        </p>
      </header>

      <main className="px-6 pb-24">
        <div className="mx-auto max-w-4xl">
          <p className="text-xs font-medium tracking-widest uppercase text-gray-400 mb-8 text-center">
            Install instructions
          </p>

          <div className="grid gap-4 md:grid-cols-3">
            {platforms.map((platform) => (
              <div
                key={platform.id}
                className="rounded-xl border border-gray-100 p-5"
              >
                <div className="mb-5">
                  <p className="text-xs text-gray-400 mb-0.5">{platform.maker}</p>
                  <h2 className="text-base font-semibold text-gray-900">
                    {platform.name}
                  </h2>
                </div>

                <ol className="space-y-4">
                  {platform.steps.map((step, i) => (
                    <li key={i} className="flex gap-3">
                      <span className="flex-shrink-0 mt-0.5 w-5 h-5 rounded-full border border-gray-200 text-gray-400 flex items-center justify-center text-[10px] font-medium">
                        {i + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-gray-700 mb-1.5">{step.label}</p>
                        {step.code && (
                          <pre className="bg-gray-50 border border-gray-100 rounded-lg p-3 text-xs text-gray-700 overflow-x-auto font-mono leading-relaxed">
                            <code>{step.code}</code>
                          </pre>
                        )}
                        {step.detail && (
                          <p className="text-xs text-gray-400 leading-relaxed">
                            {step.detail}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </div>
      </main>

      <footer className="border-t border-gray-50 px-6 py-6 text-center">
        <p className="text-xs text-gray-300">Built on the Model Context Protocol</p>
      </footer>
    </div>
  );
}
