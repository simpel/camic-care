"use client";

import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
	type AnchorHTMLAttributes,
	type RefObject,
} from "react";
import { usePathname } from "next/navigation";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import type { UIMessage } from "ai";
import {
	AlertCircle,
	ArrowUp,
	BookOpen,
	Brain,
	Check,
	ClipboardCheck,
	History,
	ListChecks,
	Loader2,
	NotebookPen,
	Scissors,
	Search,
	Target,
	type LucideIcon,
} from "lucide-react";
import { Shimmer } from "@repo/ui/components/shimmer";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
} from "@repo/ui/shadcn/components/ui/sheet";
import { Textarea } from "@repo/ui/shadcn/components/ui/textarea";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { toast } from "sonner";
import { consumePendingMessage } from "@/lib/pending-message";
import { isNewVisit, touchVisit } from "@/lib/visit-session";
import { CHAT_CARDS, ChatCardGroup, DATA_CARD_TOOL_TYPES, SessionWrapUp } from "@repo/ui/chat-cards";
import { completeSession } from "./session-actions";

// Friendly, non-technical status lines for tool calls — mirrors the tool
// names in packages/ai/src/chat/tools.ts. Anything not listed here (there
// shouldn't be any) falls back to a generic "Used <name>" label.
const TOOL_STATUS_LABELS: Record<string, string> = {
	techniques_search: "Looked through techniques",
	techniques_get: "Checked a technique",
	sessions_list: "Checked your sessions",
	sessions_get: "Checked a past session",
	recall_conversation_summaries: "Recalled past conversations",
	checkins_save: "Saved a mood check-in",
	save_conversation_summary: "Saved a summary of this conversation",
	goals_save: "Saved a goal",
	goals_list: "Checked your goals",
};

// Short, comma-joinable forms of the same tools, used when several calls
// get folded into one "Used N tools: …" line.
const TOOL_SHORT_LABELS: Record<string, string> = {
	techniques_search: "technique search",
	techniques_get: "technique lookup",
	sessions_list: "session check",
	sessions_get: "session lookup",
	recall_conversation_summaries: "conversation recall",
	checkins_save: "mood check-in",
	save_conversation_summary: "conversation summary",
	goals_save: "goal saved",
	goals_list: "goal check",
};

const TOOL_ICONS: Record<string, LucideIcon> = {
	techniques_search: Search,
	techniques_get: BookOpen,
	sessions_list: History,
	sessions_get: History,
	recall_conversation_summaries: Brain,
	checkins_save: ClipboardCheck,
	save_conversation_summary: NotebookPen,
	goals_save: Target,
	goals_list: Target,
};

function toolStatusLabel(toolName: string): string {
	return TOOL_STATUS_LABELS[toolName] ?? `Used ${toolName}`;
}

function toolShortLabel(toolName: string): string {
	return TOOL_SHORT_LABELS[toolName] ?? toolName;
}

function toolStatusIcon(toolName: string): LucideIcon {
	return TOOL_ICONS[toolName] ?? Search;
}

// True for an actual tool-call part (built-in `tool-<name>` or MCP-style
// `dynamic-tool`). UIMessage parts also include non-tool kinds — "text",
// "step-start" (a multi-step tool loop's step boundary), "reasoning",
// "source-url", "file", "data-*" — that must NOT be treated as tool calls:
// naively slicing "tool-".length off e.g. "step-start" or "reasoning" (both
// non-tool types that happen to be >= 5 chars) previously produced garbage
// labels like "start" and "ning".
function isToolPart(part: UIMessage["parts"][number]): boolean {
	return part.type === "dynamic-tool" || part.type.startsWith("tool-");
}

function toolPartInfo(part: UIMessage["parts"][number]): { toolName: string; state?: string } {
	const toolPart = part as Extract<typeof part, { type: "dynamic-tool" }> & {
		type: string;
		toolName?: string;
		state?: string;
	};
	const toolName = part.type === "dynamic-tool" ? (toolPart.toolName ?? "tool") : part.type.slice("tool-".length);
	return { toolName, state: toolPart.state };
}

type ChatErrorInfo =
	| { kind: "usage_limit"; periodEnd: string | null }
	| { kind: "generic"; message: string };

function parseError(error: Error): ChatErrorInfo {
	try {
		const data = JSON.parse(error.message) as { error?: string; periodEnd?: string | null };
		if (data.error === "usage_limit") return { kind: "usage_limit", periodEnd: data.periodEnd ?? null };
	} catch {
		// Not a JSON error body (e.g. a network failure) — fall through.
	}
	return { kind: "generic", message: error.message || "Something went wrong." };
}

// A tool call is behind-the-scenes activity, not something the assistant
// "said" — it renders as a slim, muted status line outside the message
// bubble entirely, so it stays visually secondary to actual chat messages
// rather than competing with them inside the same bordered box. Consecutive
// tool calls (no message text between them) are passed in together and
// folded into one line — e.g. "Used 2 tools: mood check-in, technique
// search" — rather than stacking a status line per call.
function ToolStatusLine({ parts }: { parts: UIMessage["parts"][number][] }) {
	const infos = parts.map(toolPartInfo);
	const pendingCount = infos.filter((i) => i.state !== "output-available" && i.state !== "output-error").length;
	const errorCount = infos.filter((i) => i.state === "output-error").length;
	const isPending = pendingCount > 0;
	const isError = errorCount > 0 && !isPending;

	let label: string;
	let Icon: LucideIcon;
	if (infos.length === 1) {
		label =
			infos[0]!.state === "output-error" && !isPending
				? `Couldn’t finish: ${toolStatusLabel(infos[0]!.toolName).toLowerCase()}`
				: toolStatusLabel(infos[0]!.toolName);
		Icon = toolStatusIcon(infos[0]!.toolName);
	} else {
		const names = infos.map((i) =>
			i.state === "output-error" ? `${toolShortLabel(i.toolName)} (failed)` : toolShortLabel(i.toolName)
		);
		label = `Used ${infos.length} tools: ${names.join(", ")}`;
		Icon = ListChecks;
	}

	return (
		<div className="flex animate-in fade-in-0 slide-in-from-bottom-1 items-center gap-1.5 py-0.5 pl-1 text-xs text-muted-foreground duration-300">
			{isPending ? (
				<Icon className="size-3.5 shrink-0 animate-pulse text-muted-foreground/70" aria-hidden />
			) : isError ? (
				<AlertCircle className="size-3.5 shrink-0 text-destructive" aria-hidden />
			) : (
				<Check className="size-3.5 shrink-0 text-muted-foreground/60" aria-hidden />
			)}
			{isPending ? (
				<Shimmer as="span" className="italic" duration={1.2}>
					{`${label}…`}
				</Shimmer>
			) : (
				<span className={cn("italic", isError && "text-destructive")}>{label}</span>
			)}
		</div>
	);
}

// Renders the present_choices tool's output as clickable option buttons —
// a real question UI for the assistant's closing "which do you want to do
// next" turns, instead of leaving the user to retype one of the options.
// Only interactive on the latest, not-yet-answered turn: once the user
// picks one (or the thread moves on), it's shown as inert history — what
// was offered, not a still-live prompt — since the picked option already
// appears as the next message.
function ChoiceButtons({
	part,
	interactive,
	onSelect,
}: {
	part: UIMessage["parts"][number];
	interactive: boolean;
	onSelect: (option: string) => void;
}) {
	const toolPart = part as Extract<typeof part, { type: "dynamic-tool" }> & {
		state?: string;
		output?: unknown;
	};
	if (toolPart.state === "output-error") return null;

	const isPending = toolPart.state !== "output-available";
	const options = (toolPart.output as { options?: string[] } | undefined)?.options ?? [];
	if (!isPending && options.length === 0) return null;

	return (
		<div className="flex animate-in fade-in-0 slide-in-from-bottom-1 flex-wrap gap-2 py-1 duration-300">
			{isPending ? (
				<Shimmer as="span" className="text-xs italic text-muted-foreground" duration={1.2}>
					Preparing options…
				</Shimmer>
			) : (
				options.map((option) => (
					<Button
						key={option}
						type="button"
						variant="outline"
						size="sm"
						disabled={!interactive}
						onClick={() => onSelect(option)}
					>
						{option}
					</Button>
				))
			)}
		</div>
	);
}

/** A present_choices call the UI can act on: its id (so an answered or
 * dismissed set is never re-offered) and the labels to show. */
type Choice = { toolCallId: string; options: string[] };

/** The choice set a message ends on, if any — the model is told to call
 * present_choices at most once and last, so the final one is the live offer.
 * Returns null for a pending or empty call, which has nothing to act on. */
function choiceFrom(message: UIMessage | undefined): Choice | null {
	if (!message || message.role !== "assistant") return null;
	for (const part of [...message.parts].reverse()) {
		if (part.type !== "tool-present_choices") continue;
		const toolPart = part as { toolCallId?: string; state?: string; output?: unknown };
		if (toolPart.state !== "output-available") return null;
		const options = (toolPart.output as { options?: string[] } | undefined)?.options ?? [];
		if (options.length === 0 || !toolPart.toolCallId) return null;
		return { toolCallId: toolPart.toolCallId, options };
	}
	return null;
}

/** Every present_choices id already in a message list — used to hold the
 * sheet back for choices that were on screen when the page loaded. */
function choiceIdsIn(messages: UIMessage[]): string[] {
	return messages
		.map((message) => choiceFrom(message)?.toolCallId)
		.filter((id): id is string => id !== undefined);
}

/** A sessions_start call the UI can act on: enough to link/open the newly
 * spawned session thread (see packages/ai/src/chat/tools.ts's tool output). */
type SessionStart = {
	toolCallId: string;
	threadId: string;
	slug: string | null;
	techniqueName: string;
	url: string;
	/** Whether this call handed back an unfinished session rather than
	 * creating one (#101). The sheet loads that session's transcript instead
	 * of opening on an empty screen, and skips the "I'd like to try…" prefill
	 * — the user is mid-way through, not starting. */
	resumed: boolean;
};

/** The sessions_start call a message ends on, if any. Mirrors choiceFrom:
 * only an already-finished call (state "output-available") has anything to
 * act on. */
function sessionStartFrom(message: UIMessage | undefined): SessionStart | null {
	if (!message || message.role !== "assistant") return null;
	for (const part of [...message.parts].reverse()) {
		if (part.type !== "tool-sessions_start") continue;
		const toolPart = part as { toolCallId?: string; state?: string; output?: unknown };
		if (toolPart.state !== "output-available") return null;
		const output = toolPart.output as
			| {
					threadId?: string;
					slug?: string | null;
					techniqueName?: string;
					url?: string;
					resumed?: boolean;
			  }
			| undefined;
		if (!output?.threadId || !output.techniqueName || !output.url || !toolPart.toolCallId) return null;
		return {
			toolCallId: toolPart.toolCallId,
			threadId: output.threadId,
			slug: output.slug ?? null,
			techniqueName: output.techniqueName,
			url: output.url,
			resumed: output.resumed === true,
		};
	}
	return null;
}

/** What the session sheet needs once a session has been closed (#117):
 * enough to draw the wrap-up, plus the call id so one completion is only
 * ever reacted to once. */
type SessionOutcome = {
	toolCallId: string;
	techniqueName: string | null;
	outcomeSummary: string | null;
};

/** The session_complete call a message ends on, if any — the model closing
 * the session it's in. Same shape of check as sessionStartFrom: only a
 * finished call that actually wrote the row (an `error` output means it
 * didn't) has anything to act on. */
function sessionCompleteFrom(message: UIMessage | undefined): SessionOutcome | null {
	if (!message || message.role !== "assistant") return null;
	for (const part of [...message.parts].reverse()) {
		if (part.type !== "tool-session_complete") continue;
		const toolPart = part as { toolCallId?: string; state?: string; output?: unknown };
		if (toolPart.state !== "output-available" || !toolPart.toolCallId) return null;
		const output = toolPart.output as
			| { techniqueName?: string | null; outcomeSummary?: string | null; error?: string }
			| undefined;
		if (output?.error) return null;
		return {
			toolCallId: toolPart.toolCallId,
			techniqueName: output?.techniqueName ?? null,
			outcomeSummary: output?.outcomeSummary ?? null,
		};
	}
	return null;
}

/** Every sessions_start id already in a message list — a resumed thread that
 * already opened this session once shouldn't reopen the sheet on load. */
function sessionStartIdsIn(messages: UIMessage[]): string[] {
	return messages
		.map((message) => sessionStartFrom(message)?.toolCallId)
		.filter((id): id is string => id !== undefined);
}

// The foreground half of present_choices: when the assistant finishes a turn
// by offering next steps, they come up as a bottom sheet, so picking one is a
// thumb-reachable tap instead of a hunt back up the transcript. The inline
// ChoiceButtons row stays as the record of what was offered — dismissing the
// sheet (to type something else instead) leaves the same options sitting in
// the thread, still clickable.
function ChoiceSheet({
	choice,
	onSelect,
	onDismiss,
}: {
	choice: Choice;
	onSelect: (option: string) => void;
	onDismiss: () => void;
}) {
	return (
		<Sheet
			open
			onOpenChange={(open) => {
				if (!open) onDismiss();
			}}
		>
			<SheetContent side="bottom" className="mx-auto container-standard gap-0 pb-2">
				<SheetHeader>
					<SheetTitle>Where do you want to go next?</SheetTitle>
					<SheetDescription>Pick one, or close this and write your own reply.</SheetDescription>
				</SheetHeader>
				<SheetFooter>
					{choice.options.map((option) => (
						<Button
							key={option}
							type="button"
							variant="outline"
							className="w-full justify-start"
							onClick={() => onSelect(option)}
						>
							{option}
						</Button>
					))}
				</SheetFooter>
			</SheetContent>
		</Sheet>
	);
}

// Renders the request_mood_rating tool's output as the 1-10 scale, so a
// check-in is one tap instead of a typed number. The tapped value is sent as
// the user's next message (see selectOption), which is what the model reads
// before calling checkins_save — the buttons are a faster way to say "7",
// not a separate write path, so nothing is stored until the model saves it.
function MoodScaleButtons({
	part,
	interactive,
	onSelect,
}: {
	part: UIMessage["parts"][number];
	interactive: boolean;
	onSelect: (value: string) => void;
}) {
	const toolPart = part as Extract<typeof part, { type: "dynamic-tool" }> & {
		state?: string;
		output?: unknown;
	};
	if (toolPart.state === "output-error") return null;

	const output = toolPart.output as { question?: string | null; min?: number; max?: number } | undefined;
	const isPending = toolPart.state !== "output-available";
	const min = output?.min ?? 1;
	const max = output?.max ?? 10;
	const ratings = Array.from({ length: max - min + 1 }, (_, i) => min + i);

	if (isPending) {
		return (
			<div className="py-1">
				<Shimmer as="span" className="text-xs italic text-muted-foreground" duration={1.2}>
					Preparing a check-in…
				</Shimmer>
			</div>
		);
	}

	return (
		<div className="flex animate-in fade-in-0 slide-in-from-bottom-1 flex-col gap-1.5 py-1 duration-300">
			<p className="text-sm text-muted-foreground">
				{output?.question || "How are you feeling right now?"}
			</p>
			<div className="flex flex-wrap gap-1.5">
				{ratings.map((rating) => (
					<Button
						key={rating}
						type="button"
						variant="outline"
						size="sm"
						className="w-9 tabular-nums"
						disabled={!interactive}
						onClick={() => onSelect(String(rating))}
					>
						{rating}
					</Button>
				))}
			</div>
			<p className="text-xs text-muted-foreground/70">
				{min} = very low · {max} = very good
			</p>
		</div>
	);
}

// The inline record of a sessions_start call: what technique the session is
// for, and a way back into it if the sheet (below) was dismissed or this is
// old history being scrolled back through. Always clickable — unlike
// present_choices/request_mood_rating, reopening a past session isn't a
// stale offer, it's the session's own permanent entry point.
function SessionStartRow({
	part,
	onOpen,
}: {
	part: UIMessage["parts"][number];
	onOpen: (session: SessionStart) => void;
}) {
	const toolPart = part as Extract<typeof part, { type: "dynamic-tool" }> & {
		toolCallId?: string;
		state?: string;
		output?: unknown;
	};
	if (toolPart.state === "output-error") return null;

	const isPending = toolPart.state !== "output-available";
	const output = toolPart.output as
		| {
				threadId?: string;
				slug?: string | null;
				techniqueName?: string;
				url?: string;
				resumed?: boolean;
		  }
		| undefined;

	if (isPending) {
		return (
			<div className="py-1">
				<Shimmer as="span" className="text-xs italic text-muted-foreground" duration={1.2}>
					Starting a session…
				</Shimmer>
			</div>
		);
	}
	if (!output?.threadId || !output.techniqueName || !toolPart.toolCallId) return null;

	const session: SessionStart = {
		toolCallId: toolPart.toolCallId,
		threadId: output.threadId,
		slug: output.slug ?? null,
		techniqueName: output.techniqueName,
		url: output.url ?? "",
		resumed: output.resumed === true,
	};

	return (
		<div className="flex animate-in fade-in-0 slide-in-from-bottom-1 items-center justify-between gap-3 border-2 border-accent bg-accent/10 px-4 py-3 duration-300">
			<p className="text-sm">
				{session.resumed ? "Session in progress: " : "Session started: "}
				<span className="font-medium">{session.techniqueName}</span>
			</p>
			<Button type="button" variant="outline" size="sm" onClick={() => onOpen(session)}>
				{session.resumed ? "Resume session" : "Open session"}
			</Button>
		</div>
	);
}

/** One toast id for the whole end-session flow (apps/web/CLAUDE.md save-state
 * rule 3) — tapping End session twice replaces its own toast. */
const END_SESSION_TOAST = "end-session";

// A session lives in a fully distinct screen (#105): technique name, an
// in-progress indicator, and its own accent — a bottom ChoiceSheet reads as
// "pick one and keep talking here", but a session is its own place, hence the
// wide side sheet with a nested, independently-scoped ChatClient rather than
// folding its messages into the main thread's own transcript.
//
// Ending it (#117) has two triggers and one path: the model calling
// session_complete (which the nested ChatClient reports back via
// onSessionComplete) and this footer's End session control (the
// completeSession server action). Both flip the thread to completed; both end
// on the same wrap-up, then a hand-back to the main thread. The difference is
// only where the wrap-up is drawn: the model's own call already renders its
// card inline in the transcript, so re-drawing it in the footer would show
// the same text twice — a manual end has no such card, so the footer draws
// one.
function SessionSheet({ session, onDismiss }: { session: SessionStart; onDismiss: () => void }) {
	const [outcome, setOutcome] = useState<SessionOutcome | null>(null);
	const [drawWrapUp, setDrawWrapUp] = useState(false);
	const [ending, setEnding] = useState(false);

	async function endSession() {
		if (ending || outcome) return;
		setEnding(true);
		toast.loading("Ending session…", { id: END_SESSION_TOAST });
		try {
			const result = await completeSession(session.threadId);
			if (!result.ok) {
				toast.error("Couldn’t end this session", { id: END_SESSION_TOAST });
				return;
			}
			toast.success("Session ended", { id: END_SESSION_TOAST });
			setOutcome({
				toolCallId: `manual:${session.threadId}`,
				techniqueName: result.techniqueName ?? session.techniqueName,
				outcomeSummary: result.outcomeSummary,
			});
			setDrawWrapUp(true);
		} catch {
			toast.error("Couldn’t end this session", { id: END_SESSION_TOAST });
		} finally {
			setEnding(false);
		}
	}

	return (
		<Sheet
			open
			onOpenChange={(open) => {
				if (!open) onDismiss();
			}}
		>
			<SheetContent side="right" className="w-[90%] gap-0 sm:max-w-none">
				<SheetHeader className="border-b-2 border-accent">
					<SheetTitle>{session.techniqueName}</SheetTitle>
					<SheetDescription>{outcome ? "Completed" : "In progress"}</SheetDescription>
				</SheetHeader>
				<div className="flex flex-1 flex-col overflow-y-auto px-4">
					<ChatClient
						threadId={session.threadId}
						initialMessages={[]}
						// A resumed session (#101) opens on what the user already did
						// in it, loaded straight away — and with an empty composer,
						// since "I'd like to try…" is the wrong thing to say halfway
						// through something you started last week.
						initialInput={
							session.resumed ? undefined : `I'd like to try the ${session.techniqueName} technique.`
						}
						history={session.resumed ? { auto: true } : undefined}
						basePath="/sessions"
						onSessionComplete={(completed) => {
							setOutcome(completed);
							setDrawWrapUp(false);
						}}
					/>
				</div>
				<SheetFooter>
					{outcome ? (
						<>
							{drawWrapUp && (
								<SessionWrapUp
									techniqueName={outcome.techniqueName}
									outcomeSummary={outcome.outcomeSummary}
									backHref={null}
								/>
							)}
							<Button type="button" variant="outline" onClick={onDismiss}>
								Back to main thread
							</Button>
						</>
					) : (
						<Button type="button" variant="outline" disabled={ending} onClick={endSession}>
							{ending && <Loader2 className="animate-spin" />}
							End session
						</Button>
					)}
				</SheetFooter>
			</SheetContent>
		</Sheet>
	);
}

// The assistant's reply stopped because it ran out of output budget, not
// because it was done (finishReason "length" — see /api/chat's
// messageMetadata). The partial text is already persisted, so the honest fix
// is to say so and offer to keep going rather than leave a sentence hanging
// mid-word with no explanation.
function TruncatedNotice({ onContinue, disabled }: { onContinue: () => void; disabled: boolean }) {
	return (
		<div className="flex animate-in fade-in-0 items-center gap-2 py-0.5 pl-1 text-xs text-muted-foreground duration-300">
			<Scissors className="size-3.5 shrink-0" aria-hidden />
			<span className="italic">That reply got cut off.</span>
			<Button
				type="button"
				variant="link"
				size="sm"
				className="h-auto p-0 text-xs"
				disabled={disabled}
				onClick={onContinue}
			>
				Continue
			</Button>
		</div>
	);
}

function MarkdownLink({ ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) {
	return <a {...props} target="_blank" rel="noopener noreferrer" />;
}

const MARKDOWN_COMPONENTS = { a: MarkdownLink };

function MessageBubble({ isUser, text }: { isUser: boolean; text: string }) {
	return (
		<div className={cn("flex animate-in fade-in-0 slide-in-from-bottom-1 duration-300", isUser ? "justify-end" : "justify-start")}>
			<div
				className={cn(
					"max-w-[85%] px-4 py-3 sm:max-w-[75%]",
					isUser
						? "border-2 border-primary bg-primary text-primary-foreground"
						: "border-2 border-border bg-secondary"
				)}
			>
				<div
					className={cn(
						"break-words text-balance [&>*+*]:mt-2",
						"[&_a]:underline [&_a]:underline-offset-2 [&_a:hover]:no-underline",
						"[&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 [&_li+li]:mt-1"
					)}
				>
					<Markdown remarkPlugins={[remarkGfm]} components={MARKDOWN_COMPONENTS}>
						{text}
					</Markdown>
				</div>
			</div>
		</div>
	);
}

type MessageGroup =
	| { type: "text"; text: string }
	| { type: "tools"; parts: UIMessage["parts"][number][] }
	| { type: "choice"; part: UIMessage["parts"][number] }
	| { type: "mood-scale"; part: UIMessage["parts"][number] }
	| { type: "session-start"; part: UIMessage["parts"][number] }
	| { type: "card"; part: UIMessage["parts"][number] }
	| { type: "card-group"; parts: UIMessage["parts"][number][] };

// The UI-only tools (packages/ai/src/chat/tools.ts) plus sessions_start: none
// of these render as a "used a tool" status line — present_choices/
// request_mood_rating fetch nothing at all, and sessions_start does a real
// write but its result is a session to open, not background activity — so
// all three get their own interactive row instead of folding into one.
const UI_TOOL_GROUPS: Record<string, "choice" | "mood-scale" | "session-start"> = {
	"tool-present_choices": "choice",
	"tool-request_mood_rating": "mood-scale",
	"tool-sessions_start": "session-start",
};

function ChatMessageRow({
	message,
	interactive,
	onSelectOption,
	onOpenSession,
}: {
	message: UIMessage;
	/** Whether this is the latest, not-yet-superseded turn — controls
	 * whether any present_choices buttons in it are still clickable. */
	interactive: boolean;
	onSelectOption: (option: string) => void;
	onOpenSession: (session: SessionStart) => void;
}) {
	const isUser = message.role === "user";
	// Rendered in original order (not grouped by role) so a tool call that
	// happened between two text segments shows up between them, matching
	// how the exchange actually unfolded rather than lumping all status
	// lines above or below the message text. Runs of consecutive plain tool
	// calls are then folded into a single group so they render as one
	// combined status line instead of one per call — the UI-only tools
	// (see UI_TOOL_GROUPS) are never folded in, since they render as their
	// own button row rather than a status line.
	const renderableParts = message.parts.filter(
		(p) => (p.type === "text" && p.text.trim().length > 0) || isToolPart(p)
	);

	if (renderableParts.length === 0) {
		// An assistant message can exist in `messages` (status flips to
		// "streaming") before its first text/tool part has arrived — show the
		// same animated indicator as the pre-message gap instead of a static,
		// dead-looking "…" bubble. (A user message always has text by the
		// time it's sent, so this path is assistant-only in practice.)
		return isUser ? <MessageBubble isUser={isUser} text="…" /> : <ThinkingIndicator />;
	}

	const groups: MessageGroup[] = [];
	for (const part of renderableParts) {
		if (part.type === "text") {
			groups.push({ type: "text", text: part.text });
			continue;
		}
		const uiToolGroup = UI_TOOL_GROUPS[part.type];
		if (uiToolGroup) {
			groups.push({ type: uiToolGroup, part });
			continue;
		}
		// A read-only data tool with a card of its own (see @repo/ui/chat-cards): it
		// renders its own result inline instead of folding into the muted
		// "used a tool" status line, so it never joins a run of them. Runs of
		// these are folded into one "card-group", which draws as a single
		// standalone panel for one call or a tabbed mini-dashboard for several
		// (#122's dispatch-by-call-count rule) — session_complete is excluded
		// from that fold (see DATA_CARD_TOOL_TYPES) and always keeps its own
		// "card" group instead, since it ends a session on its own turn.
		if (DATA_CARD_TOOL_TYPES.has(part.type)) {
			const last = groups.at(-1);
			if (last?.type === "card-group") {
				last.parts.push(part);
			} else {
				groups.push({ type: "card-group", parts: [part] });
			}
			continue;
		}
		if (CHAT_CARDS[part.type]) {
			groups.push({ type: "card", part });
			continue;
		}
		const last = groups.at(-1);
		if (last?.type === "tools") {
			last.parts.push(part);
		} else {
			groups.push({ type: "tools", parts: [part] });
		}
	}

	return (
		<div className="flex flex-col gap-1">
			{groups.map((group, i) => {
				if (group.type === "text") return <MessageBubble key={i} isUser={isUser} text={group.text} />;
				if (group.type === "tools") return <ToolStatusLine key={i} parts={group.parts} />;
				if (group.type === "mood-scale")
					return (
						<MoodScaleButtons key={i} part={group.part} interactive={interactive} onSelect={onSelectOption} />
					);
				if (group.type === "session-start")
					return <SessionStartRow key={i} part={group.part} onOpen={onOpenSession} />;
				if (group.type === "card") {
					const Card = CHAT_CARDS[group.part.type];
					return Card ? <Card key={i} part={group.part} /> : null;
				}
				if (group.type === "card-group") return <ChatCardGroup key={i} parts={group.parts} />;
				return <ChoiceButtons key={i} part={group.part} interactive={interactive} onSelect={onSelectOption} />;
			})}
		</div>
	);
}

/** What a surface has to say about a thread's stored scrollback (#102).
 * Present at all = there is a thread behind whatever is on screen; the
 * transcript itself is never rendered up front. */
export type ChatHistory = {
	/** The newest persisted message at render time. The first page walks back
	 * from it *inclusively* (nothing has drawn it yet); null means the thread
	 * is empty, so there's nothing to offer. Omit it to just take the newest
	 * page, which is what the session sheet does on a resume. */
	anchorId?: string | null;
	/** Load the first page straight away instead of waiting for the button —
	 * a resumed session opens on what the user already did in it, where the
	 * main thread deliberately opens on a clean greeting. */
	auto?: boolean;
};

type HistoryPage = {
	messages: { id: string; role: string; parts: unknown }[];
	nextCursor: string | null;
	hasMore: boolean;
};

/** The element that actually scrolls. The transcript container is
 * `overflow-y-auto`, but on a short page the document is the scroller
 * instead — prepending history has to compensate on whichever one it is, or
 * the view jumps to a message the user wasn't reading. */
function scrollHeightOf(el: HTMLElement | null): number {
	if (el && el.scrollHeight > el.clientHeight + 1) return el.scrollHeight;
	return document.documentElement.scrollHeight;
}

function scrollBySelfOrWindow(el: HTMLElement | null, delta: number) {
	if (delta === 0) return;
	if (el && el.scrollHeight > el.clientHeight + 1) {
		el.scrollTop += delta;
		return;
	}
	window.scrollBy(0, delta);
}

/**
 * Lazily pages a thread's stored messages in, oldest-direction (#102). The
 * loaded pages live outside `useChat`'s own `messages`: history is read-only
 * scrollback, and folding it into the hook's state would put it back in
 * play as conversation the client could resend.
 */
function useThreadHistory(
	threadId: string | undefined,
	history: ChatHistory | undefined,
	scrollRef: RefObject<HTMLDivElement | null>,
	bottomRef: RefObject<HTMLDivElement | null>
) {
	const [older, setOlder] = useState<UIMessage[]>([]);
	const [loading, setLoading] = useState(false);
	const [hasMore, setHasMore] = useState(Boolean(threadId && history));
	const [started, setStarted] = useState(false);
	// The next page's cursor, and whether it includes the cursor message
	// itself (only the first page does — see ChatHistory.anchorId).
	const cursor = useRef<{ before?: string; inclusive: boolean }>({
		before: history?.anchorId ?? undefined,
		inclusive: true,
	});
	const inFlight = useRef(false);
	// Captured before a page is prepended, applied once the DOM has it.
	const heightBefore = useRef<number | null>(null);
	// An auto-loaded first page is the transcript the user came back to, so
	// it lands at the bottom (the latest exchange) rather than holding the
	// position of an empty screen.
	const jumpToBottom = useRef(false);
	const startedRef = useRef(false);
	const autoRef = useRef(history?.auto === true);

	const loadMore = useCallback(async () => {
		if (!threadId || inFlight.current) return;
		const firstAutoPage = autoRef.current && !startedRef.current;
		inFlight.current = true;
		startedRef.current = true;
		setLoading(true);
		setStarted(true);
		try {
			const params = new URLSearchParams({ threadId });
			if (cursor.current.before) params.set("before", cursor.current.before);
			if (cursor.current.inclusive) params.set("inclusive", "1");
			const res = await fetch(`/api/chat/history?${params.toString()}`);
			if (!res.ok) throw new Error(`history request failed: ${res.status}`);
			const page = (await res.json()) as HistoryPage;

			if (firstAutoPage) {
				jumpToBottom.current = true;
			} else {
				heightBefore.current = scrollHeightOf(scrollRef.current);
			}
			setOlder((current) => [
				...page.messages.map((m) => ({
					id: m.id,
					role: m.role as UIMessage["role"],
					parts: m.parts as UIMessage["parts"],
				})),
				...current,
			]);
			cursor.current = { before: page.nextCursor ?? undefined, inclusive: false };
			setHasMore(page.hasMore && page.nextCursor !== null);
		} catch (err) {
			console.error("[chat] failed to load earlier messages", err);
			toast.error("Couldn’t load earlier messages");
		} finally {
			inFlight.current = false;
			setLoading(false);
		}
	}, [threadId, scrollRef]);

	// Keep the reading position put: the page just grew upwards, so scroll
	// down by exactly how much it grew.
	useLayoutEffect(() => {
		if (jumpToBottom.current) {
			jumpToBottom.current = false;
			heightBefore.current = null;
			bottomRef.current?.scrollIntoView({ block: "end" });
			return;
		}
		if (heightBefore.current === null) return;
		const grew = scrollHeightOf(scrollRef.current) - heightBefore.current;
		heightBefore.current = null;
		scrollBySelfOrWindow(scrollRef.current, grew);
	}, [older, scrollRef, bottomRef]);

	const auto = history?.auto === true;
	useEffect(() => {
		if (!auto || startedRef.current) return;
		void loadMore();
	}, [auto, loadMore]);

	return { older, loading, hasMore, started, loadMore };
}

/**
 * The top of the transcript once history is in play: the one-tap entry into
 * the thread behind an ephemeral greeting, and — once tapped — the sentinel
 * that keeps pulling the next page in as the user scrolls up.
 */
function HistoryTop({
	loading,
	hasMore,
	started,
	onLoad,
}: {
	loading: boolean;
	hasMore: boolean;
	started: boolean;
	onLoad: () => void;
}) {
	const sentinelRef = useRef<HTMLDivElement>(null);
	// One page per time the sentinel comes into view. Prepending a page
	// normally pushes it back off screen, but on a surface too short to
	// scroll it would stay visible — and an always-visible sentinel would
	// pull the entire thread in one page at a time.
	const armed = useRef(true);

	// Only after the first deliberate tap: before that, the whole point is
	// that arriving at the thread doesn't drag the past in with it.
	useEffect(() => {
		const el = sentinelRef.current;
		if (!el || !started || !hasMore) return;
		const observer = new IntersectionObserver((entries) => {
			const entry = entries.at(-1);
			if (!entry) return;
			if (!entry.isIntersecting) {
				armed.current = true;
				return;
			}
			if (!armed.current) return;
			armed.current = false;
			onLoad();
		});
		observer.observe(el);
		return () => observer.disconnect();
	}, [started, hasMore, onLoad]);

	if (!started) {
		return (
			<div className="flex justify-center py-1">
				<Button type="button" variant="ghost" size="sm" disabled={loading} onClick={onLoad}>
					{loading && <Loader2 className="animate-spin" />}
					Show earlier messages
				</Button>
			</div>
		);
	}

	return (
		<div className="flex justify-center py-1" ref={sentinelRef}>
			{loading ? (
				<Shimmer as="span" className="text-xs italic text-muted-foreground" duration={1.2}>
					Loading earlier messages…
				</Shimmer>
			) : hasMore ? (
				<Button type="button" variant="ghost" size="sm" onClick={onLoad}>
					Show earlier messages
				</Button>
			) : (
				<span className="text-xs italic text-muted-foreground">That’s the start of this thread.</span>
			)}
		</div>
	);
}

// Shown while waiting for the assistant's first token — signals the
// request is in flight before any message content exists to render.
function ThinkingIndicator() {
	return (
		<div className="flex animate-in fade-in-0 justify-start duration-300">
			<div className="flex items-center gap-2 border-2 border-border bg-secondary px-4 py-3">
				<div className="flex items-center gap-1">
					<span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/50 [animation-delay:-0.3s]" />
					<span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/50 [animation-delay:-0.15s]" />
					<span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/50" />
				</div>
				<Shimmer as="span" className="text-sm">
					Thinking…
				</Shimmer>
			</div>
		</div>
	);
}

export function ChatClient({
	threadId,
	initialMessages,
	initialInput,
	basePath = "/sessions",
	history,
	onSessionComplete,
	autoSendPendingMessage = false,
	trackVisit = false,
}: {
	threadId?: string;
	initialMessages: UIMessage[];
	/** Prefills the composer (e.g. from a technique's "Start session" entry
	 * point) — editable, not auto-sent, so the user still chooses when and
	 * what to send first. */
	initialInput?: string;
	/** Permalink prefix a brand-new chat's URL is soft-navigated to once the
	 * server assigns a thread id + slug (see the effect below). */
	basePath?: string;
	/** Stored scrollback for `threadId`, loaded on demand rather than
	 * rendered up front (#102) — see ChatHistory. Omit it for a surface that
	 * already renders the whole transcript itself (the permalink page). */
	history?: ChatHistory;
	/** Fired once when the model closes this session with session_complete
	 * (#117), so the surface hosting the chat — today the session sheet —
	 * can switch to its completed state. Only meaningful for a session
	 * thread; the tool doesn't exist on a main thread. */
	onSessionComplete?: (outcome: SessionOutcome) => void;
	/** Main-thread landing only (#118): on mount, check `sessionStorage` for a
	 * message the logged-out homepage composer stashed before sending the
	 * visitor through sign-in (and onboarding, if any), and — unlike
	 * `initialInput` — send it immediately rather than just prefilling the
	 * composer, since it's a message the user already committed to sending
	 * once. A no-op when nothing is stashed, which is the common case. */
	autoSendPendingMessage?: boolean;
	/** Main-thread landing only: opens centered (composer + greeting, no
	 * scrolling transcript) on a fresh visit — see `@/lib/visit-session` for
	 * what "fresh" means — and switches to the normal bottom-pinned
	 * conversation layout the moment a message goes out this visit. A session
	 * thread (the session sheet) never passes this — it's always mid-thing,
	 * never a "visit" of its own. */
	trackVisit?: boolean;
}) {
	const [input, setInput] = useState(initialInput ?? "");
	const currentThreadId = useRef(threadId);
	const bottomRef = useRef<HTMLDivElement>(null);
	const transcriptRef = useRef<HTMLDivElement>(null);
	const textareaRef = useRef<HTMLTextAreaElement>(null);
	// Lazy-initialized so the localStorage read only happens once, on mount,
	// for the one instance that cares (trackVisit) — a session sheet's nested
	// ChatClient never even calls isNewVisit().
	const [isCentered, setIsCentered] = useState(() => trackVisit && isNewVisit());

	// Renews the visit and drops out of the centered layout the moment the
	// visitor actually sends something this visit — called from submit(),
	// selectOption(), and the pending-message auto-send effect below, i.e.
	// every path that puts a new user message on the wire.
	function commitVisit() {
		if (!trackVisit) return;
		touchVisit();
		setIsCentered(false);
	}

	// Stored scrollback, if this surface offers any. `older` renders above
	// `messages` — so on the return landing the ephemeral greeting stays put
	// at the bottom and the real thread grows in above it (#102).
	const {
		older,
		loading: loadingHistory,
		hasMore: hasMoreHistory,
		started: historyStarted,
		loadMore: loadHistory,
	} = useThreadHistory(threadId, history, transcriptRef, bottomRef);

	// Choice sets that must not open as a sheet: ones already answered or
	// dismissed here, plus everything that was on screen at mount. The sheet
	// is a reaction to a turn that just landed — a thread resumed at a
	// question, or the greeting's own quick starts, shouldn't greet you with
	// a modal on arrival. Both stay available as the inline button row.
	const [handledChoiceIds, setHandledChoiceIds] = useState<string[]>(() =>
		choiceIdsIn(initialMessages)
	);

	// Same "not on arrival" rule as handledChoiceIds, plus manualSessionStart
	// for reopening an older sessions_start row explicitly (see
	// SessionStartRow) — that one's allowed to bypass the auto-open gating
	// entirely, since a deliberate click is never a surprise modal.
	const [handledSessionStartIds, setHandledSessionStartIds] = useState<string[]>(() =>
		sessionStartIdsIn(initialMessages)
	);
	const [manualSessionStart, setManualSessionStart] = useState<SessionStart | null>(null);

	const [transport] = useState(
		() =>
			new DefaultChatTransport({
				api: "/api/chat",
				// Send only the newest message — the server is the source of
				// truth for history (loaded fresh from the DB on every turn),
				// per the AI SDK's recommended persistence pattern. Keeps
				// requests small and means a locally-stale/interrupted message
				// (e.g. a live reasoning part orphaned by a dropped stream)
				// can never poison a later turn.
				prepareSendMessagesRequest: ({ messages }) => ({
					body: { threadId: currentThreadId.current, message: messages.at(-1) },
				}),
			})
	);

	const { messages, setMessages, sendMessage, status, error, regenerate, clearError } = useChat({
		transport,
		messages: initialMessages,
	});

	const pathname = usePathname();

	// Out-of-credits hard stop (#106): a turn that 402s with `usage_limit`
	// never reaches the model — the composer is never disabled for it, so the
	// user can keep typing and sending. Each blocked send renders as a
	// `tool-upgrade_required` card, the same one the server persists (see
	// `/api/chat`) so a reload still ends on it.
	useEffect(() => {
		if (!error) return;
		const info = parseError(error);
		if (info.kind !== "usage_limit") return;
		const toolCallId = `synthetic-upgrade-required-${Date.now()}`;
		setMessages((current) => [
			...current,
			{
				id: toolCallId,
				role: "assistant",
				parts: [
					{
						type: "tool-upgrade_required",
						toolCallId,
						state: "output-available",
						input: {},
						output: { periodEnd: info.periodEnd, returnPath: pathname },
					},
				],
			} as UIMessage,
		]);
		// The synthetic card is now the record of this — clear the hook's own
		// error so the generic error banner below doesn't also render for the
		// same 402.
		clearError();
	}, [error, clearError, setMessages, pathname]);

	const isBusy = status === "submitted" || status === "streaming";
	// "submitted" covers the gap between sending and the first streamed
	// chunk arriving — there's no message content to render yet, so show a
	// dedicated thinking indicator instead of an empty stretch of silence.
	const isThinking = status === "submitted";

	// Once the server assigns a thread id (a brand-new chat's first
	// response), track it locally so the transport's `body()` sends it on
	// every later turn, and move the URL to the thread's permalink without
	// a navigation/remount — a plain history update is enough since the
	// hook already holds all the state the permalink page would load fresh.
	useEffect(() => {
		const last = messages.at(-1);
		const metadata = last?.metadata as { threadId?: string; slug?: string | null } | undefined;
		const metaThreadId = metadata?.threadId;
		if (metaThreadId && metaThreadId !== currentThreadId.current) {
			const wasNewChat = !currentThreadId.current;
			currentThreadId.current = metaThreadId;
			if (wasNewChat) {
				window.history.replaceState(null, "", `${basePath}/${metadata?.slug ?? metaThreadId}`);
			}
		}
	}, [messages, basePath]);

	useEffect(() => {
		bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
	}, [messages]);

	// Sends a message stashed before sign-in (#118), if this is the main
	// thread landing and one is waiting. `consumePendingMessage` clears the
	// stash on the very first read, so this is safe to run twice under
	// StrictMode's dev double-invoke without sending the message twice.
	useEffect(() => {
		if (!autoSendPendingMessage) return;
		const text = consumePendingMessage();
		if (text) {
			commitVisit();
			sendMessage({ text });
		}
	}, [autoSendPendingMessage, sendMessage]);

	// Report a session the model just closed to whoever is hosting this chat
	// (the session sheet). Keyed on the tool call id so a re-render, or the
	// same completed call still sitting at the end of the transcript, only
	// ever reports once — and so a thread reopened after completion doesn't
	// re-announce an ending the user already saw.
	const reportedCompletionId = useRef<string | null>(null);
	useEffect(() => {
		if (!onSessionComplete) return;
		const completed = sessionCompleteFrom(messages.at(-1));
		if (!completed || reportedCompletionId.current === completed.toolCallId) return;
		reportedCompletionId.current = completed.toolCallId;
		onSessionComplete(completed);
	}, [messages, onSessionComplete]);

	function submit() {
		const text = input.trim();
		if (!text || isBusy) return;
		setInput("");
		commitVisit();
		sendMessage({ text });
	}

	// Sends a button's label (a present_choices option, or a mood rating from
	// the 1-10 scale) as if the user had typed it.
	function selectOption(option: string) {
		if (isBusy) return;
		if (activeChoice) markChoiceHandled(activeChoice.toolCallId);
		commitVisit();
		sendMessage({ text: option });
	}

	function markSessionStartHandled(toolCallId: string) {
		setHandledSessionStartIds((handled) =>
			handled.includes(toolCallId) ? handled : [...handled, toolCallId]
		);
	}

	function markChoiceHandled(toolCallId: string) {
		setHandledChoiceIds((handled) =>
			handled.includes(toolCallId) ? handled : [...handled, toolCallId]
		);
	}

	function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
		if (e.key === "Enter" && !e.shiftKey) {
			e.preventDefault();
			submit();
		}
	}

	// usage_limit errors never reach here — the effect above intercepts them
	// (synthetic card + clearError) before this render settles, so only a
	// genuine mid-stream failure shows the generic retry banner.
	const errorInfo = error ? parseError(error) : null;
	const genericError = errorInfo?.kind === "generic" ? errorInfo : null;

	// Whether the newest assistant turn stopped for lack of output budget
	// rather than because it was finished (`/api/chat` flags it on the
	// message's metadata). Only ever true for a turn streamed in this
	// session: metadata isn't persisted, so a reload shows the partial reply
	// without the notice — fine, since the offer to continue is only useful
	// while the thread is still in front of you.
	const lastMessage = messages.at(-1);
	const lastWasTruncated =
		!isBusy &&
		lastMessage?.role === "assistant" &&
		(lastMessage.metadata as { truncated?: boolean } | undefined)?.truncated === true;

	// The offer to raise as a sheet: the newest turn's choices, once that turn
	// has finished streaming (mid-stream the model may still be writing, and a
	// sheet sliding up over a half-written reply reads as an interruption).
	const newestChoice = choiceFrom(lastMessage);
	const activeChoice =
		!isBusy && newestChoice && !handledChoiceIds.includes(newestChoice.toolCallId)
			? newestChoice
			: null;

	// Same pattern as activeChoice, for a session the model just started —
	// plus manualSessionStart, set when the user taps "Open session" on an
	// older SessionStartRow (that always wins, regardless of isBusy/handled).
	const newestSessionStart = sessionStartFrom(lastMessage);
	const activeSessionStart =
		!isBusy && newestSessionStart && !handledSessionStartIds.includes(newestSessionStart.toolCallId)
			? newestSessionStart
			: null;
	const sessionStartToShow = manualSessionStart ?? activeSessionStart;

	function dismissSessionSheet() {
		if (manualSessionStart) {
			setManualSessionStart(null);
		} else if (activeSessionStart) {
			markSessionStartHandled(activeSessionStart.toolCallId);
		}
	}

	return (
		<div
			className={cn(
				"flex min-h-[70vh] flex-col transition-[justify-content] duration-300",
				isCentered && "justify-center"
			)}
		>
			<div
				ref={transcriptRef}
				className={cn(
					"flex flex-col gap-4",
					isCentered ? "py-8" : "flex-1 overflow-y-auto py-8"
				)}
			>
				{history && threadId && (
					<HistoryTop
						loading={loadingHistory}
						hasMore={hasMoreHistory}
						started={historyStarted}
						onLoad={loadHistory}
					/>
				)}
				{/* Real scrollback, above whatever this surface opened on. Never
				    interactive: an offer made three days ago isn't live now. */}
				{older.map((message) => (
					<ChatMessageRow
						key={message.id}
						message={message}
						interactive={false}
						onSelectOption={selectOption}
						onOpenSession={setManualSessionStart}
					/>
				))}
				{messages.length === 0 && older.length === 0 && (
					<p className="text-lg text-muted-foreground text-balance">
						What&rsquo;s on your mind?
					</p>
				)}
				{messages.map((message) => (
					<ChatMessageRow
						key={message.id}
						message={message}
						interactive={!isBusy && message.id === messages.at(-1)?.id}
						onSelectOption={selectOption}
						onOpenSession={setManualSessionStart}
					/>
				))}
				{lastWasTruncated && (
					<TruncatedNotice onContinue={() => selectOption("Continue.")} disabled={isBusy} />
				)}
				{isThinking && <ThinkingIndicator />}
				<div ref={bottomRef} />
			</div>

			{genericError && (
				<div className="mb-4 flex animate-in fade-in-0 slide-in-from-top-1 items-center justify-between gap-4 border-2 border-destructive/40 bg-destructive/5 px-4 py-3 text-sm duration-300">
					<p className="text-balance">{genericError.message}</p>
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() => {
							clearError();
							regenerate();
						}}
					>
						Try again
					</Button>
				</div>
			)}

			{activeChoice && (
				<ChoiceSheet
					choice={activeChoice}
					onSelect={selectOption}
					onDismiss={() => markChoiceHandled(activeChoice.toolCallId)}
				/>
			)}

			{sessionStartToShow && (
				<SessionSheet session={sessionStartToShow} onDismiss={dismissSessionSheet} />
			)}

			<div className="flex items-end gap-2 border-2 border-border bg-secondary p-2">
				<Textarea
					ref={textareaRef}
					value={input}
					onChange={(e) => setInput(e.target.value)}
					onKeyDown={handleKeyDown}
					placeholder="Type a message… (Enter to send, Shift+Enter for a new line)"
					disabled={isBusy}
					className="min-h-11 flex-1 resize-none border-none bg-transparent shadow-none focus-visible:ring-0"
				/>
				<Button
					type="button"
					size="icon"
					disabled={isBusy || input.trim().length === 0}
					onClick={submit}
					aria-label="Send message"
				>
					{isBusy ? <Loader2 className="animate-spin" /> : <ArrowUp />}
				</Button>
			</div>
		</div>
	);
}
