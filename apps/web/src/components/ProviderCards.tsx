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
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet"
import type { Provider, Step } from "@/data/tools"

interface ProviderCardsProps {
  providers: Provider[]
  mcpUrl: string
}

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
  mcpUrl,
}: {
  steps: Step[]
  color: string
  mcpUrl: string
}) {
  return (
    <div>
      {steps.map((step, i) => {
        const isLast = i === steps.length - 1
        return (
          <div key={i} className="flex gap-4">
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

function ProviderSheet({ provider, mcpUrl }: { provider: Provider; mcpUrl: string }) {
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
          <StepList steps={provider.steps} color={provider.color} mcpUrl={mcpUrl} />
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

export function ProviderCards({ providers, mcpUrl }: ProviderCardsProps) {
  const cardStyle = { backdropFilter: "blur(12px)" }
  const cardClass = "bg-white/80 border-white/70"

  return (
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
          <ProviderSheet provider={provider} mcpUrl={mcpUrl} />
        </Sheet>
      ))}
    </div>
  )
}
