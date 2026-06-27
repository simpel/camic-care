import { ExternalLink, Zap } from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const mcpUrl = import.meta.env.VITE_BASE_MCP_URL as string;

type Tool = {
  id: string;
  name: string;
  description: string;
  examplePrompt: string;
};

const tools: Tool[] = [
  {
    id: "hello-world",
    name: "Hello World",
    description:
      "A simple greeting tool that responds with a personalised hello message.",
    examplePrompt: "Say hello to Ada",
  },
  {
    id: "reframing",
    name: "Cognitive Reframing",
    description:
      "Guides you through a CBT-based reframing session — examine automatic negative thoughts, spot cognitive distortions, and build a more balanced perspective.",
    examplePrompt: "Help me reframe a situation I'm struggling with",
  },
];

function GradientBackground() {
  return (
    <div
      className="fixed inset-0 overflow-hidden pointer-events-none"
      style={{ zIndex: 0 }}
    >
      {/* Brand green — left */}
      <div
        className="absolute"
        style={{
          top: 0,
          left: "5%",
          width: "28vw",
          height: "100vh",
          borderRadius: "9999px",
          background:
            "linear-gradient(180deg, rgba(34,197,94,0.22) 0%, rgba(16,185,129,0.28) 40%, rgba(52,211,153,0.18) 75%, rgba(34,197,94,0.08) 100%)",
          filter: "blur(80px)",
          animation: "bar-drift-1 22s ease-in-out infinite alternate",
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
          height: "100vh",
          borderRadius: "9999px",
          background:
            "linear-gradient(180deg, rgba(99,102,241,0.18) 0%, rgba(79,70,229,0.26) 45%, rgba(129,140,248,0.2) 75%, rgba(99,102,241,0.08) 100%)",
          filter: "blur(80px)",
          animation: "bar-drift-2 28s ease-in-out infinite alternate",
          animationDelay: "-10s",
          willChange: "transform",
        }}
      />
      {/* Violet — right */}
      <div
        className="absolute"
        style={{
          top: 0,
          left: "62%",
          width: "30vw",
          height: "100vh",
          borderRadius: "9999px",
          background:
            "linear-gradient(180deg, rgba(139,92,246,0.16) 0%, rgba(167,139,250,0.24) 40%, rgba(196,181,253,0.18) 75%, rgba(139,92,246,0.07) 100%)",
          filter: "blur(80px)",
          animation: "bar-drift-3 20s ease-in-out infinite alternate",
          animationDelay: "-7s",
          willChange: "transform",
        }}
      />
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-xs font-medium tracking-widest uppercase text-gray-400 mb-8 text-center">
      {children}
    </p>
  );
}

const brand = {
  anthropic: "#C15F3C",
  openai: "#10A37F",
  vscode: "#007ACC",
  cursor: "#14120B",
};

const cardStyle = {
  backdropFilter: "blur(12px)",
};

const cardClass = "bg-white/80 border-white/70";

function brandedCard(color: string): React.CSSProperties {
  return { ...cardStyle, borderTop: `2px solid ${color}` };
}

function ProviderLabel({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <p className="text-xs font-medium" style={{ color }}>
      {children}
    </p>
  );
}

export function App() {
  const vsCodePayload = JSON.stringify({ name: "therapy", url: mcpUrl });
  const cursorPayload = btoa(JSON.stringify({ url: mcpUrl }));

  return (
    <div className="min-h-screen bg-gray-50 font-sans relative">
      <GradientBackground />

      <div className="relative z-10">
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
          <div className="mx-auto max-w-4xl space-y-16">
            {/* Install section */}
            <section>
              <SectionLabel>Connect your AI assistant</SectionLabel>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                {/* Claude */}
                <Card className={cardClass} style={brandedCard(brand.anthropic)}>
                  <CardHeader>
                    <ProviderLabel color={brand.anthropic}>Anthropic</ProviderLabel>
                    <CardTitle>Claude</CardTitle>
                  </CardHeader>
                  <CardContent className="text-sm text-gray-600 space-y-3">
                    <p>
                      Go to Settings → Integrations → Add integration and paste
                      the server URL below.
                    </p>
                    <p className="text-xs text-gray-400">Paste this URL:</p>
                    <code className="block text-xs bg-gray-50/90 border border-gray-100 rounded-lg p-2 font-mono break-all">
                      {mcpUrl}
                    </code>
                  </CardContent>
                  <CardFooter>
                    <Button asChild className="w-full">
                      <a
                        href="https://claude.ai/settings/connectors"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink className="w-4 h-4" />
                        Open connector settings →
                      </a>
                    </Button>
                  </CardFooter>
                </Card>

                {/* ChatGPT */}
                <Card className={cardClass} style={brandedCard(brand.openai)}>
                  <CardHeader>
                    <ProviderLabel color={brand.openai}>OpenAI</ProviderLabel>
                    <CardTitle>ChatGPT</CardTitle>
                  </CardHeader>
                  <CardContent className="text-sm text-gray-600 space-y-3">
                    <p>
                      Enable Developer Mode first (Settings → Advanced →
                      Developer Mode), then go to Settings to add the URL.
                    </p>
                    <p className="text-xs text-gray-400">Paste this URL:</p>
                    <code className="block text-xs bg-gray-50/90 border border-gray-100 rounded-lg p-2 font-mono break-all">
                      {mcpUrl}
                    </code>
                  </CardContent>
                  <CardFooter>
                    <Button asChild className="w-full">
                      <a
                        href="https://chatgpt.com/settings"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink className="w-4 h-4" />
                        Open connector settings →
                      </a>
                    </Button>
                  </CardFooter>
                </Card>

                {/* VS Code */}
                <Card className={cardClass} style={brandedCard(brand.vscode)}>
                  <CardHeader>
                    <ProviderLabel color={brand.vscode}>Microsoft</ProviderLabel>
                    <CardTitle>VS Code</CardTitle>
                  </CardHeader>
                  <CardContent className="text-sm text-gray-600">
                    <p>
                      Click the button to install the MCP server directly into
                      VS Code or VS Code Insiders.
                    </p>
                  </CardContent>
                  <CardFooter className="flex gap-2 flex-wrap">
                    <Button asChild size="sm" className="flex-1">
                      <a
                        href={`vscode:mcp/install?${encodeURIComponent(vsCodePayload)}`}
                      >
                        <Zap className="w-4 h-4" />
                        Install in VS Code
                      </a>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <a
                        href={`vscode-insiders:mcp/install?${encodeURIComponent(vsCodePayload)}`}
                      >
                        Insiders
                      </a>
                    </Button>
                  </CardFooter>
                </Card>

                {/* Cursor */}
                <Card className={cardClass} style={brandedCard(brand.cursor)}>
                  <CardHeader>
                    <ProviderLabel color={brand.cursor}>Anysphere</ProviderLabel>
                    <CardTitle>Cursor</CardTitle>
                  </CardHeader>
                  <CardContent className="text-sm text-gray-600">
                    <p>
                      Click the button to install the MCP server directly into
                      Cursor.
                    </p>
                  </CardContent>
                  <CardFooter>
                    <Button asChild className="w-full">
                      <a
                        href={`cursor://anysphere.cursor-deeplink/mcp/install?name=therapy&config=${cursorPayload}`}
                      >
                        <Zap className="w-4 h-4" />
                        Install in Cursor
                      </a>
                    </Button>
                  </CardFooter>
                </Card>
              </div>
            </section>

            {/* Tools section */}
            <section>
              <SectionLabel>Available tools</SectionLabel>
              <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                {tools.map((tool) => (
                  <Card key={tool.id} className={cardClass} style={cardStyle}>
                    <CardHeader>
                      <CardTitle>{tool.name}</CardTitle>
                      <CardDescription>{tool.description}</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="flex items-start gap-2 flex-wrap">
                        <Badge variant="secondary">Example prompt</Badge>
                        <span className="text-sm text-gray-400 italic">
                          {tool.examplePrompt}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </section>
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
