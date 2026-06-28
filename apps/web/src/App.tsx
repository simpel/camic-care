import * as React from "react"
import { ExternalLink, Copy, Check } from "lucide-react"
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardFooter,
} from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet"

const mcpUrl = import.meta.env.VITE_BASE_MCP_URL as string

type Tool = {
  id: string
  name: string
  description: string
  examplePrompt: string
}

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
]

type Step = {
  title: string
  body: string
  showUrl?: boolean
}

type Provider = {
  id: string
  company: string
  name: string
  color: string
  tagline: string
  href: string
  cta: string
  steps: Step[]
}

const providers: Provider[] = [
  {
    id: "claude",
    company: "Anthropic",
    name: "Claude",
    color: "#C15F3C",
    tagline: "Connect this toolkit to any Claude conversation.",
    href: "https://claude.ai/customize/connectors",
    cta: "Open Connectors",
    steps: [
      {
        title: "Sign in to Claude",
        body: "Go to claude.ai. A Pro or Max plan is required to add custom connectors.",
      },
      {
        title: "Open Connectors",
        body: 'Click Customize in the left sidebar, then select Connectors.',
      },
      {
        title: "Add a custom connector",
        body: 'Click + and choose Add custom connector.',
      },
      {
        title: "Paste the server URL",
        body: "Copy the URL below and paste it into the server URL field.",
        showUrl: true,
      },
      {
        title: "Save and enable",
        body: "Click Add to save. In any chat, click + → Connectors and toggle this connector on.",
      },
    ],
  },
  {
    id: "chatgpt",
    company: "OpenAI",
    name: "ChatGPT",
    color: "#10A37F",
    tagline: "Add this toolkit as a custom app in ChatGPT.",
    href: "https://chatgpt.com/settings",
    cta: "Open Settings",
    steps: [
      {
        title: "Sign in to ChatGPT",
        body: "Go to chatgpt.com. A Plus, Pro, Business, or Enterprise plan is required.",
      },
      {
        title: "Enable Developer mode",
        body: "Open Settings → Apps, scroll to Advanced settings, and toggle Developer mode on.",
      },
      {
        title: "Create an app",
        body: "Click Create app and paste the server URL below into the server URL field.",
        showUrl: true,
      },
      {
        title: "Activate in a chat",
        body: "Start a new conversation, click +, and select your app to enable it for that session.",
      },
    ],
  },
  {
    id: "copilot",
    company: "Microsoft",
    name: "Copilot Studio",
    color: "#0078D4",
    tagline: "Add this toolkit as an MCP tool in a Copilot agent.",
    href: "https://copilotstudio.microsoft.com",
    cta: "Open Copilot Studio",
    steps: [
      {
        title: "Sign in to Copilot Studio",
        body: "Go to copilotstudio.microsoft.com and sign in with your Microsoft account.",
      },
      {
        title: "Open or create an agent",
        body: "Select an existing agent from the home screen, or create a new one.",
      },
      {
        title: "Add a new tool",
        body: "Go to Tools → Add a tool → New tool → Model Context Protocol.",
      },
      {
        title: "Paste the server URL",
        body: "Give the connection a name and paste the URL below into the server URL field.",
        showUrl: true,
      },
      {
        title: "Click Create",
        body: "Save the tool. Your agent can now call this toolkit during conversations.",
      },
    ],
  },
]

function GradientBackground() {
  return (
    <div
      className="fixed inset-0 overflow-hidden pointer-events-none"
      style={{ zIndex: 0 }}
    >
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
  )
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-xs font-medium tracking-widest uppercase text-gray-400 mb-8 text-center">
      {children}
    </p>
  )
}

const cardStyle = { backdropFilter: "blur(12px)" }
const cardClass = "bg-white/80 border-white/70"

function CopyBlock({ url }: { url: string }) {
  const [copied, setCopied] = React.useState(false)

  const handleCopy = async () => {
    await navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="mt-3 flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 pl-3 pr-2 py-2">
      <code className="flex-1 text-xs font-mono text-gray-600 break-all leading-relaxed">
        {url}
      </code>
      <button
        onClick={handleCopy}
        className="shrink-0 rounded p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
        aria-label="Copy URL"
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 text-green-500" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
      </button>
    </div>
  )
}

function StepList({
  steps,
  color,
}: {
  steps: Step[]
  color: string
}) {
  return (
    <div>
      {steps.map((step, i) => {
        const isLast = i === steps.length - 1
        return (
          <div key={i} className="flex gap-4">
            {/* number + connector line */}
            <div className="flex flex-col items-center">
              <div
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold"
                style={{ borderColor: color, color }}
              >
                {i + 1}
              </div>
              {!isLast && (
                <div className="mt-1 w-px grow bg-gray-200" />
              )}
            </div>
            {/* step content */}
            <div className={!isLast ? "pb-7" : ""}>
              <p className="text-sm font-semibold text-gray-900 leading-7">
                {step.title}
              </p>
              <p className="text-sm text-gray-500 leading-relaxed">
                {step.body}
              </p>
              {step.showUrl && <CopyBlock url={mcpUrl} />}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function ProviderSheet({ provider }: { provider: Provider }) {
  return (
    <SheetContent>
      <div className="flex h-full flex-col overflow-hidden">
        <SheetHeader>
          <p className="text-xs font-semibold tracking-wide uppercase" style={{ color: provider.color }}>
            {provider.company}
          </p>
          <SheetTitle>Connect to {provider.name}</SheetTitle>
          <SheetDescription>{provider.tagline}</SheetDescription>
        </SheetHeader>

        <div className="h-px bg-gray-100" />

        <div className="flex-1 overflow-y-auto px-6 py-6">
          <StepList steps={provider.steps} color={provider.color} />
        </div>

        <div className="border-t border-gray-100 px-6 py-5">
          <Button asChild className="w-full">
            <a href={provider.href} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="w-4 h-4" />
              {provider.cta} →
            </a>
          </Button>
        </div>
      </div>
    </SheetContent>
  )
}

export function App() {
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
            {/* Connect section */}
            <section>
              <SectionLabel>Connect your AI assistant</SectionLabel>
              <div className="grid gap-4 md:grid-cols-3">
                {providers.map((provider) => (
                  <Sheet key={provider.id}>
                    <Card
                      className={cardClass}
                      style={{
                        ...cardStyle,
                        borderTop: `2px solid ${provider.color}`,
                      }}
                    >
                      <CardHeader>
                        <p
                          className="text-xs font-semibold tracking-wide uppercase"
                          style={{ color: provider.color }}
                        >
                          {provider.company}
                        </p>
                        <CardTitle>{provider.name}</CardTitle>
                      </CardHeader>
                      <CardContent className="text-sm text-gray-500 leading-relaxed">
                        {provider.tagline}
                      </CardContent>
                      <CardFooter>
                        <SheetTrigger asChild>
                          <Button className="w-full">Connect →</Button>
                        </SheetTrigger>
                      </CardFooter>
                    </Card>
                    <ProviderSheet provider={provider} />
                  </Sheet>
                ))}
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
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <p className="text-sm text-gray-500 leading-relaxed">
                        {tool.description}
                      </p>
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
  )
}
