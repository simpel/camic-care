import * as React from "react"
import { ArrowRight, ExternalLink, Copy, Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
	Sheet,
	SheetContent,
	SheetHeader,
	SheetTitle,
	SheetDescription,
} from "@/components/ui/sheet"
import type { Provider } from "@/data/tools"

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
				className="shrink-0 rounded p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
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

function StepList({ steps, mcpUrl }: { steps: Provider["steps"]; mcpUrl: string }) {
	return (
		<div className="space-y-6">
			{steps.map((step, i) => (
				<div key={i}>
					<p className="text-sm font-medium text-foreground mb-1">
						{i + 1}. {step.title}
					</p>
					<p className="text-sm text-muted-foreground leading-relaxed">{step.body}</p>
					{step.showUrl && <CopyBlock url={mcpUrl} />}
				</div>
			))}
		</div>
	)
}

export interface HeroSectionProps {
	providers: Provider[]
	mcpUrl: string
}

export function HeroSection({ providers, mcpUrl }: HeroSectionProps) {
	const [picking, setPicking] = React.useState(false)
	const [activeProvider, setActiveProvider] = React.useState<Provider | null>(null)
	const [sheetOpen, setSheetOpen] = React.useState(false)

	const handleSelect = (provider: Provider) => {
		setActiveProvider(provider)
		setSheetOpen(true)
	}

	return (
		<>
			<section
				className="relative w-full px-6 pt-28 pb-16 text-center"
				style={{
					backgroundImage: "url('/header.png')",
					backgroundSize: "cover",
					backgroundPosition: "top center",
				}}
			>
				<div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-background" />
				<div className="relative z-10 mx-auto max-w-2xl">
					<h1 className="text-6xl text-foreground mb-5">therapy</h1>
					<p className="text-base text-muted-foreground leading-relaxed mb-10 max-w-md mx-auto">
						20+ structured therapy techniques, available inside Claude, ChatGPT, and Copilot. Connect once, use in any conversation.
					</p>

					{!picking ? (
						<>
							<Button onClick={() => setPicking(true)}>
								<ArrowRight />
								Start using it
							</Button>

						</>
					) : (
						<div className="mt-2">
							<p className="text-xs uppercase tracking-widest text-muted-foreground mb-6">
								Choose your assistant
							</p>
							<div className="grid gap-3 sm:grid-cols-3 text-left">
								{providers.map((provider) => (
									<button
										key={provider.id}
										onClick={() => handleSelect(provider)}
										className="rounded border border-border bg-card p-5 text-left transition-colors hover:bg-card/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
									>
										<p className="text-sm font-medium text-foreground mb-1.5">{provider.name}</p>
										<p className="text-xs text-muted-foreground leading-relaxed">
											{provider.tagline}
										</p>
									</button>
								))}
							</div>
						</div>
					)}
				</div>
			</section>

			{activeProvider && (
				<Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
					<SheetContent>
						<div className="flex h-full flex-col overflow-hidden">
							<SheetHeader>
								<SheetTitle>Connect to {activeProvider.name}</SheetTitle>
								<SheetDescription>{activeProvider.tagline}</SheetDescription>
							</SheetHeader>
							<div className="flex-1 overflow-y-auto px-6 py-6">
								<StepList steps={activeProvider.steps} mcpUrl={mcpUrl} />
							</div>
							<div className="px-6 py-5">
								<Button
									render={
										<a href={activeProvider.href} target="_blank" rel="noopener noreferrer" />
									}
									className="w-full"
								>
									<ExternalLink />
									{activeProvider.cta}
								</Button>
							</div>
						</div>
					</SheetContent>
				</Sheet>
			)}
		</>
	)
}
