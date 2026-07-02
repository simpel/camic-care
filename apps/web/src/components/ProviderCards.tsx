import * as React from "react"
import { ExternalLink, Copy, Check } from "lucide-react"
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
    <div className="mt-3 flex items-center gap-2 rounded border border-border bg-muted pl-3 pr-2 py-2">
      <code className="flex-1 text-xs font-mono text-muted-foreground break-all leading-relaxed">
        {url}
      </code>
      <button
        onClick={handleCopy}
        className="shrink-0 rounded p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        aria-label="Copy URL"
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 text-primary" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
      </button>
    </div>
  )
}

function StepList({ steps, mcpUrl }: { steps: Step[]; mcpUrl: string }) {
  return (
    <div className="space-y-6">
      {steps.map((step, i) => (
        <div key={i}>
          <p className="text-sm font-medium text-foreground mb-1">
            {i + 1}. {step.title}
          </p>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {step.body}
          </p>
          {step.showUrl && <CopyBlock url={mcpUrl} />}
        </div>
      ))}
    </div>
  )
}

function ProviderSheet({ provider, mcpUrl }: { provider: Provider; mcpUrl: string }) {
  return (
    <SheetContent>
      <div className="flex h-full flex-col overflow-hidden">
        <SheetHeader>
          <SheetTitle>Connect to {provider.name}</SheetTitle>
          <SheetDescription>{provider.tagline}</SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          <StepList steps={provider.steps} mcpUrl={mcpUrl} />
        </div>

        <div className="px-6 py-5">
          <Button render={<a href={provider.href} target="_blank" rel="noopener noreferrer" />} className="w-full">
            <ExternalLink className="w-4 h-4" />
            {provider.cta}
          </Button>
        </div>
      </div>
    </SheetContent>
  )
}

export function ProviderCards({ providers, mcpUrl }: ProviderCardsProps) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {providers.map((provider) => (
        <Sheet key={provider.id}>
          <div className="bg-card rounded border border-border p-6 flex flex-col">
            <p className="text-base font-medium text-foreground mb-2">{provider.name}</p>
            <p className="text-sm text-muted-foreground leading-relaxed flex-1 mb-6">
              {provider.tagline}
            </p>
            <SheetTrigger render={<Button className="w-full" />}>
              <ExternalLink className="w-4 h-4" />
              Connect
            </SheetTrigger>
          </div>
          <ProviderSheet provider={provider} mcpUrl={mcpUrl} />
        </Sheet>
      ))}
    </div>
  )
}
