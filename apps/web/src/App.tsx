import { useEffect, useRef } from "react";
import gsap from "gsap";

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

function GradientBackground() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const ctx = gsap.context(() => {
      const els = Array.from(containerRef.current!.children) as HTMLElement[];
      const durations = [24, 30, 20];
      const delays = [0, 8, 16];
      // Each bar travels a different x range so they cross and separate organically
      const ranges = [
        [-180, 140],
        [-140, 200],
        [-200, 100],
      ] as const;

      els.forEach((el, i) => {
        gsap.to(el, {
          x: `random(${ranges[i][0]}, ${ranges[i][1]})`,
          duration: durations[i],
          ease: "sine.inOut",
          repeat: -1,
          yoyo: true,
          repeatRefresh: true,
          delay: delays[i],
        });
      });
    }, containerRef);

    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 overflow-hidden pointer-events-none"
      style={{ zIndex: 0 }}
    >
      {/* Brand green — left third */}
      <div
        className="absolute"
        style={{
          top: 0,
          left: "5%",
          width: "28vw",
          height: "120vh",
          borderRadius: "9999px",
          background:
            "linear-gradient(180deg, rgba(34,197,94,0.22) 0%, rgba(16,185,129,0.28) 40%, rgba(52,211,153,0.18) 75%, rgba(34,197,94,0.08) 100%)",
          filter: "blur(80px)",
          willChange: "transform",
        }}
      />
      {/* Indigo — center */}
      <div
        className="absolute"
        style={{
          top: 0,
          left: "35%",
          width: "26vw",
          height: "120vh",
          borderRadius: "9999px",
          background:
            "linear-gradient(180deg, rgba(99,102,241,0.18) 0%, rgba(79,70,229,0.26) 45%, rgba(129,140,248,0.2) 75%, rgba(99,102,241,0.08) 100%)",
          filter: "blur(80px)",
          willChange: "transform",
        }}
      />
      {/* Violet — right third */}
      <div
        className="absolute"
        style={{
          top: 0,
          left: "62%",
          width: "30vw",
          height: "120vh",
          borderRadius: "9999px",
          background:
            "linear-gradient(180deg, rgba(139,92,246,0.16) 0%, rgba(167,139,250,0.24) 40%, rgba(196,181,253,0.18) 75%, rgba(139,92,246,0.07) 100%)",
          filter: "blur(80px)",
          willChange: "transform",
        }}
      />
    </div>
  );
}

export function App() {
  return (
    <div className="min-h-screen bg-gray-50 font-sans relative">
      <GradientBackground />

      <div className="relative" style={{ zIndex: 1 }}>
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
                  className="rounded-xl border border-white/70 bg-white/80 p-5 shadow-sm"
                  style={{ backdropFilter: "blur(12px)" }}
                >
                  <div className="mb-5">
                    <p className="text-xs text-gray-400 mb-0.5">
                      {platform.maker}
                    </p>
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
                          <p className="text-sm text-gray-700 mb-1.5">
                            {step.label}
                          </p>
                          {step.code && (
                            <pre className="bg-gray-50/90 border border-gray-100 rounded-lg p-3 text-xs text-gray-700 overflow-x-auto font-mono leading-relaxed">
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

        <footer className="border-t border-gray-100/60 px-6 py-6 text-center">
          <p className="text-xs text-gray-300">
            Built on the Model Context Protocol
          </p>
        </footer>
      </div>
    </div>
  );
}
