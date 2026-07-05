import * as React from "react"
import { useEffect, useRef, useState } from "react"
import gsap from "gsap"
import { Copy, Check, ExternalLink, ArrowRight, Plug, Sun, Moon, Monitor } from "lucide-react"
import { HeroBackground } from "@/components/hero-background"
import { Button } from "@/components/ui/button"
import {
	Sheet,
	SheetContent,
	SheetHeader,
	SheetTitle,
	SheetDescription,
} from "@/components/ui/sheet"
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "@/components/ui/tooltip"
import { ClaudeIcon } from "@/components/icons/claude-icon"
import { ChatGPTIcon } from "@/components/icons/chatgpt-icon"
import { CopilotIcon } from "@/components/icons/copilot-icon"
import type { Provider } from "@/data/tools"

type Tool = {
	id: string
	name: string
	headline: string | null
	schoolId: string | null
	schoolName: string | null
	schoolSlug: string | null
	public: number
}

const PROVIDER_ICONS: Record<string, React.FC<{ className?: string }>> = {
	claude: ClaudeIcon,
	chatgpt: ChatGPTIcon,
	copilot: CopilotIcon,
}

function ToolCard({ tool }: { tool: Tool }) {
	return (
		<a
			href={`/school/${tool.schoolSlug}/tool/${tool.id}`}
			className="group block border border-border/50 bg-background/55 backdrop-blur-sm rounded-md p-5 mb-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
		>
			{(tool.schoolName || !tool.schoolId) && (
				<p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-2">
					{!tool.schoolId ? "Meta" : tool.schoolName}
				</p>
			)}
			<p className="text-base font-medium text-foreground leading-snug mb-2 group-hover:underline underline-offset-2">
				{tool.name}
			</p>
			<p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
				{tool.headline}
			</p>
			<div className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
				Read more
				<ArrowRight className="h-3 w-3 transition-transform duration-150 group-hover:translate-x-1" />
			</div>
		</a>
	)
}

function ScrollColumn({
	tools,
	pixelsPerSecond = 25,
	startOffset = 0,
}: {
	tools: Tool[]
	pixelsPerSecond?: number
	startOffset?: number
}) {
	const wrapRef = useRef<HTMLDivElement>(null)
	const tweenRef = useRef<gsap.core.Tween | null>(null)
	const doubled = [...tools, ...tools]

	useEffect(() => {
		const el = wrapRef.current
		if (!el) return undefined

		const singleHeight = el.scrollHeight / 2
		const initialY = -(startOffset % singleHeight)

		gsap.set(el, { y: initialY })

		tweenRef.current = gsap.to(el, {
			y: initialY - singleHeight,
			duration: singleHeight / pixelsPerSecond,
			ease: "none",
			repeat: -1,
		})

		return () => { tweenRef.current?.kill() }
	}, [pixelsPerSecond, startOffset])

	const pause = () => tweenRef.current?.pause()
	const resume = () => tweenRef.current?.resume()

	return (
		<div
			className="w-1/2 overflow-hidden"
			onMouseEnter={pause}
			onMouseLeave={resume}
		>
			<div ref={wrapRef}>
				{doubled.map((tool, i) => (
					<ToolCard key={`${tool.id}-${i}`} tool={tool} />
				))}
			</div>
		</div>
	)
}

function HorizontalRow({
	tools,
	pixelsPerSecond = 30,
	reverse = false,
}: {
	tools: Tool[]
	pixelsPerSecond?: number
	reverse?: boolean
}) {
	const wrapRef = useRef<HTMLDivElement>(null)
	const tweenRef = useRef<gsap.core.Tween | null>(null)
	const doubled = [...tools, ...tools]

	useEffect(() => {
		const el = wrapRef.current
		if (!el) return undefined

		const singleWidth = el.scrollWidth / 2
		const initialX = reverse ? -singleWidth : 0

		gsap.set(el, { x: initialX })

		tweenRef.current = gsap.to(el, {
			x: reverse ? 0 : -singleWidth,
			duration: singleWidth / pixelsPerSecond,
			ease: "none",
			repeat: -1,
		})

		return () => { tweenRef.current?.kill() }
	}, [pixelsPerSecond, reverse])

	const pause = () => tweenRef.current?.pause()
	const resume = () => tweenRef.current?.resume()

	return (
		<div className="overflow-hidden" onMouseEnter={pause} onMouseLeave={resume} onTouchStart={resume}>
			<div ref={wrapRef} className="flex gap-3 w-max">
				{doubled.map((tool, i) => (
					<div key={`${tool.id}-${i}`} className="w-64 shrink-0">
						<ToolCard tool={tool} />
					</div>
				))}
			</div>
		</div>
	)
}

function CopyBlock({ url }: { url: string }) {
	const [copied, setCopied] = useState(false)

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

function StepList({ steps }: { steps: Provider["steps"] }) {
	return (
		<ol className="space-y-5">
			{steps.map((step, i) => (
				<li key={i} className="flex gap-3">
					<span className="shrink-0 mt-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-muted text-[10px] font-semibold text-muted-foreground">
						{i + 1}
					</span>
					<div>
						<p className="text-sm font-medium text-foreground leading-snug">{step.title}</p>
						<p className="text-sm text-muted-foreground leading-relaxed mt-0.5">{step.body}</p>
					</div>
				</li>
			))}
		</ol>
	)
}

type ThemeMode = "light" | "dark" | "system"

const THEME_CYCLE: ThemeMode[] = ["light", "dark", "system"]

const THEME_ICONS: Record<ThemeMode, React.FC<{ className?: string }>> = {
	light: Sun,
	dark: Moon,
	system: Monitor,
}

const THEME_LABELS: Record<ThemeMode, string> = {
	light: "Light",
	dark: "Dark",
	system: "System",
}

function applyTheme(mode: ThemeMode) {
	if (mode === "system") {
		const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches
		document.documentElement.classList.toggle("dark", prefersDark)
		localStorage.removeItem("theme")
	} else {
		document.documentElement.classList.toggle("dark", mode === "dark")
		localStorage.setItem("theme", mode)
	}
}

function ThemeToggle() {
	const [mode, setMode] = useState<ThemeMode>("system")

	useEffect(() => {
		const stored = localStorage.getItem("theme")
		if (stored === "light" || stored === "dark") setMode(stored)
		else setMode("system")
	}, [])

	const toggle = () => {
		const next = THEME_CYCLE[(THEME_CYCLE.indexOf(mode) + 1) % THEME_CYCLE.length]
		applyTheme(next)
		setMode(next)
	}

	const Icon = THEME_ICONS[mode]

	return (
		<div className="fixed bottom-5 right-5 z-50">
			<TooltipProvider>
				<Tooltip>
					<TooltipTrigger
						render={
							<button
								onClick={toggle}
								aria-label="Toggle theme"
								className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background/80 backdrop-blur-sm text-muted-foreground shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
							/>
						}
					>
						<Icon className="h-4 w-4" />
					</TooltipTrigger>
					<TooltipContent side="left">{THEME_LABELS[mode]}</TooltipContent>
				</Tooltip>
			</TooltipProvider>
		</div>
	)
}

export interface HeroFullProps {
	tools: Tool[]
	providers: Provider[]
	mcpUrl: string
	isLoggedIn?: boolean
}

export function HeroFull({ tools, providers, mcpUrl, isLoggedIn }: HeroFullProps) {


	console.log(tools)

	const [activeProvider, setActiveProvider] = useState<Provider | null>(null)
	const [sheetOpen, setSheetOpen] = useState(false)
	const [genericOpen, setGenericOpen] = useState(false)

	const col1 = tools.filter((_, i) => i % 2 === 0)
	const col2 = tools.filter((_, i) => i % 2 !== 0)

	const handleSelect = (provider: Provider) => {
		setActiveProvider(provider)
		setSheetOpen(true)
	}

	return (
		<>
			<ThemeToggle />
			<div className="relative flex flex-col min-h-screen md:grid md:grid-cols-6 md:h-screen md:overflow-hidden">
				<HeroBackground />

				{/* Left — 3 cols */}
				<div className="relative z-10 md:col-span-3 flex flex-col flex-1 md:flex-none p-10 lg:p-16">

					<div className="relative z-10 flex flex-col flex-1">
						<p className="text-[11px] uppercase tracking-widest text-muted-foreground">
							therapy
						</p>

						<div className="flex-1 flex flex-col justify-center">
							<h1 className="text-4xl lg:text-5xl text-foreground mb-5 leading-tight">
								Therapy techniques inside your AI assistant
							</h1>
							<p className="text-sm text-muted-foreground leading-relaxed mb-8 max-w-xs">
								{tools.length}+ evidence-based methods from CBT, ACT, DBT, mindfulness, and
								more. Connect once — available in every conversation.
							</p>

							<div className="flex flex-col gap-2 md:self-start">
								{providers.map((p) => {
									const Icon = PROVIDER_ICONS[p.id]
									const comingSoon = p.id !== "claude"
									return (
										<button
											key={p.id}
											onClick={comingSoon ? undefined : () => handleSelect(p)}
											disabled={comingSoon}
											className="w-full text-left rounded-md px-4 py-3 text-sm font-medium text-white flex items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:cursor-not-allowed disabled:opacity-60"
											style={{ backgroundColor: p.color }}
										>
											{Icon && <Icon className="h-5 w-5 shrink-0" />}
											<span className="flex-1">Connect with {p.name}</span>
											{comingSoon && (
												<span className="rounded-full bg-background/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider">
													Coming soon
												</span>
											)}
										</button>
									)
								})}

								<button
									onClick={() => setGenericOpen(true)}
									className="w-full text-left rounded-md px-4 py-3 text-sm font-medium flex items-center gap-3 transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 bg-muted text-muted-foreground border border-border"
								>
									<Plug className="h-5 w-5 shrink-0" />
									Install in any MCP client
								</button>
							</div>
						</div>

						<p className="text-xs text-muted-foreground relative z-10">
							{isLoggedIn ? (
								<a
									href="/home"
									className="underline underline-offset-2 hover:text-foreground transition-colors"
								>
									Go to your dashboard
								</a>
							) : (
								<>
									<a
										href="/signup"
										className="underline underline-offset-2 hover:text-foreground transition-colors"
									>
										Sign up
									</a>{" "}
									to track sessions
								</>
							)}
						</p>
					</div>
				</div>

				{/* Desktop: vertical scroll columns */}
				<div className="relative z-10 hidden md:flex md:col-span-3 overflow-hidden gap-3 px-4">
					<ScrollColumn tools={col1} pixelsPerSecond={25} startOffset={0} />
					<ScrollColumn tools={col2} pixelsPerSecond={22} startOffset={280} />
				</div>

				{/* Mobile: horizontal scroll rows */}
				<div className="relative z-10 flex flex-col gap-3 py-6 md:hidden">
					<HorizontalRow tools={col1} pixelsPerSecond={40} />
					<HorizontalRow tools={col2} pixelsPerSecond={35} reverse />
				</div>
			</div>

			{activeProvider && (
				<Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
					<SheetContent>
						<div className="flex h-full flex-col overflow-hidden">
							<SheetHeader>
								<SheetTitle>Connect to {activeProvider.name}</SheetTitle>
								<SheetDescription>{activeProvider.tagline}</SheetDescription>
							</SheetHeader>
							<div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
								<div>
									<p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">
										Server URL
									</p>
									<CopyBlock url={mcpUrl} />
								</div>

								<Button
									render={
										<a
											href={activeProvider.href}
											target="_blank"
											rel="noopener noreferrer"
										/>
									}
									className="w-full"
								>
									<ExternalLink />
									{activeProvider.cta}
								</Button>

								<div>
									<p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-4">
										Setup steps
									</p>
									<StepList steps={activeProvider.steps} />
								</div>
							</div>
						</div>
					</SheetContent>
				</Sheet>
			)}

			<Sheet open={genericOpen} onOpenChange={setGenericOpen}>
				<SheetContent>
					<div className="flex h-full flex-col overflow-hidden">
						<SheetHeader>
							<SheetTitle>Install MCP server</SheetTitle>
							<SheetDescription>
								Works in any client that supports Streamable HTTP — Cursor, VS Code, Claude
								Code, LibreChat, and more.
							</SheetDescription>
						</SheetHeader>
						<div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
							<div>
								<p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">
									Server URL
								</p>
								<CopyBlock url={mcpUrl} />
							</div>

							<div>
								<p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-4">
									Setup steps
								</p>
								<StepList
									steps={[
										{
											title: "Copy the server URL",
											body: "Use the URL above — it uses the Streamable HTTP transport (no auth required).",
										},
										{
											title: "Add to your MCP client",
											body: 'In your client\'s MCP settings, add a new server and paste the URL. Label it "Therapy" or anything you like.',
										},
										{
											title: "Start a session",
											body: "Enable the server in a conversation. Type a prompt or ask the orchestrator what to try first.",
										},
									]}
								/>
							</div>


						</div>
					</div>
				</SheetContent>
			</Sheet>
		</>
	)
}
