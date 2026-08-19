"use client";

import { type AnchorHTMLAttributes, type ComponentType } from "react";
import type { UIMessage } from "ai";
import {
	Activity,
	AlertCircle,
	BookOpen,
	Brain,
	Check,
	ClipboardCheck,
	CreditCard,
	Dumbbell,
	History,
	ListChecks,
	NotebookPen,
	Scissors,
	Search,
	Sparkles,
	Target,
	type LucideIcon,
} from "lucide-react";
import { Shimmer } from "@repo/ui/components/shimmer";
import { Message, MessageContent, MessageResponse } from "@repo/ui/components/ai-elements/message";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { cn } from "@repo/ui/shadcn/lib/utils";
import {
	CHAT_CARDS as SHARED_CHAT_CARDS,
	ChatCardGroup,
	DATA_CARD_TOOL_TYPES,
	type ChatCardProps,
} from "@repo/ui/chat-cards";
import { UpgradeRequiredCard } from "./upgrade-required-card";
import { SessionReferenceCard } from "./session-reference-card";

// Same one-tool-one-card map as `@repo/ui`'s `CHAT_CARDS`, with two synthetic,
// app-local additions: `tool-upgrade_required` (its CTA is a dialog backed by
// app-only `/api/billing/*` routes, see `upgrade-required-card.tsx`) and
// `tool-session_reference` (#124 — the pointer left in the main thread when a
// session elsewhere completes; app-local because its link target is a page
// route, `@repo/ui` has no business knowing this app's URL shape).
const CHAT_CARDS: Record<string, ComponentType<ChatCardProps>> = {
	...SHARED_CHAT_CARDS,
	"tool-upgrade_required": UpgradeRequiredCard,
	"tool-session_reference": SessionReferenceCard,
};

// System-level notices, not assistant speech: a paywall stop and a session's
// end-of-line receipt (in its own thread, or — tool-session_reference — a
// pointer to one elsewhere). Centered in the thread instead of sitting on
// the assistant's left edge like the rest of its turn.
const CENTERED_CARD_TOOL_TYPES = new Set<string>([
	"tool-upgrade_required",
	"tool-session_complete",
	"tool-session_reference",
]);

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
	billing_status: "Checked billing status",
	exercises_list: "Checked available exercises",
	exercise_present: "Prepared interactive exercise",
	exercise_save: "Saved exercise submission",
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
	billing_status: "billing status",
	exercises_list: "exercise catalog",
	exercise_present: "exercise widget",
	exercise_save: "exercise saved",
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
	billing_status: CreditCard,
	exercises_list: Dumbbell,
	exercise_present: Sparkles,
	exercise_save: Activity,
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
				? `Couldn't finish: ${toolStatusLabel(infos[0]!.toolName).toLowerCase()}`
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

// Renders the present_choices tool's output as an inline row of reply
// options, in place of the assistant's closing "which do you want to do
// next" line — the user taps a button instead of retyping one of the
// options. The lead-in line comes from the tool's own `question` argument
// (mirrors MoodScaleButtons below), not a separate assistant text bubble:
// that's what keeps this to one turn instead of a text message stacked on
// top of a second, visually competing card. Styled to match
// MoodScaleButtons/SessionStartRow — no bordered box — rather than standing
// out as its own boxed component.
//
// Only interactive on the latest, not-yet-answered turn. Once the user picks
// one, `picked` names it and the row stays as the record of the exchange —
// the chosen option marked as such, the rest faded — rather than buttons
// that look live but aren't.
function ChoiceButtons({
	part,
	interactive,
	picked,
	onSelect,
}: {
	part: UIMessage["parts"][number];
	interactive: boolean;
	/** The option this set was answered with, if it was (see pickedChoicesIn). */
	picked: string | null;
	onSelect: (option: string) => void;
}) {
	const toolPart = part as Extract<typeof part, { type: "dynamic-tool" }> & {
		state?: string;
		output?: unknown;
	};
	if (toolPart.state === "output-error") return null;

	const isPending = toolPart.state !== "output-available";
	const output = toolPart.output as { question?: string | null; options?: string[] } | undefined;
	const options = output?.options ?? [];
	if (!isPending && options.length === 0) return null;

	if (isPending) {
		return (
			<div data-tool="present_choices" data-component="ChoiceButtons" className="py-1">
				<Shimmer as="span" className="text-xs italic text-muted-foreground" duration={1.2}>
					Preparing options…
				</Shimmer>
			</div>
		);
	}

	const answered = picked !== null;
	// Only the live, unanswered set invites a click. An answered one is
	// history: the pick already went out as the next message, so re-clicking
	// it would just send it twice.
	const clickable = interactive && !answered;

	return (
		<div
			data-tool="present_choices"
			data-component="ChoiceButtons"
			className="flex animate-in fade-in-0 slide-in-from-bottom-1 flex-col gap-1.5 py-1 duration-300"
		>
			<p className="text-sm text-muted-foreground">
				{answered ? "You picked" : output?.question || "Pick one, or write your own reply"}
			</p>
			<div className="flex flex-col gap-1.5">
				{options.map((option) => {
					const isPicked = option === picked;
					return (
						<Button
							key={option}
							type="button"
							variant={isPicked ? "default" : "outline"}
							size="sm"
							className={cn(
								"h-auto w-full justify-start whitespace-normal py-2 text-left",
								// Not `disabled`: an answered set is a record, and greying
								// every label out makes the pick itself hard to read.
								!clickable && "pointer-events-none",
								answered && !isPicked && "opacity-50"
							)}
							aria-disabled={!clickable}
							aria-pressed={answered ? isPicked : undefined}
							onClick={() => clickable && onSelect(option)}
						>
							{isPicked && <Check className="size-3.5 shrink-0" aria-hidden />}
							{option}
						</Button>
					);
				})}
			</div>
			{!answered && output?.question && (
				<p className="text-xs text-muted-foreground/70">Or write your own reply</p>
			)}
		</div>
	);
}

/** Which option each present_choices set was answered with, keyed by tool
 * call id. A pick is sent verbatim as the user's next message (see
 * chat-client.tsx's selectOption), so the answer is readable straight off the
 * transcript — no extra state to keep in sync, and it survives a reload. */
export function pickedChoicesIn(messages: UIMessage[]): Map<string, string> {
	const picked = new Map<string, string>();
	// The reply to an offer is the next user turn, whatever assistant text or
	// tool calls happen to sit between them — so carry the open offer forward
	// until one arrives, then close it either way (a typed reply that matches
	// nothing means the user answered in their own words).
	let open: Choice | null = null;
	for (const message of messages) {
		if (message.role === "user") {
			if (open) {
				const text = message.parts
					.filter((part): part is Extract<typeof part, { type: "text" }> => part.type === "text")
					.map((part) => part.text)
					.join("")
					.trim();
				const match = open.options.find((option) => option === text);
				if (match) picked.set(open.toolCallId, match);
				open = null;
			}
			continue;
		}
		open = choiceFrom(message) ?? open;
	}
	return picked;
}

/** A present_choices call the UI can act on: its id (so an answered set can
 * be matched back to what answered it) and the labels to show. */
export type Choice = { toolCallId: string; options: string[] };

/** The choice set a message ends on, if any — the model is told to call
 * present_choices at most once and last, so the final one is the live offer.
 * Returns null for a pending or empty call, which has nothing to act on. */
export function choiceFrom(message: UIMessage | undefined): Choice | null {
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

/** A tool-upgrade_required call a message ends on, if any — mirrors
 * choiceFrom. `resolved` mirrors the flag ChatClient sets once `?upgraded=1`
 * comes back from Stripe Checkout for this thread (see upgrade-required-card.tsx). */
export function upgradeRequiredFrom(
	message: UIMessage | undefined
): { toolCallId: string; resolved: boolean } | null {
	if (!message || message.role !== "assistant") return null;
	for (const part of [...message.parts].reverse()) {
		if (part.type !== "tool-upgrade_required") continue;
		const toolPart = part as { toolCallId?: string; state?: string; output?: unknown };
		if (toolPart.state !== "output-available" || !toolPart.toolCallId) return null;
		const output = toolPart.output as { resolved?: boolean } | undefined;
		return { toolCallId: toolPart.toolCallId, resolved: output?.resolved === true };
	}
	return null;
}

/** A sessions_start call the UI can act on: enough to link/open the newly
 * spawned session thread (see packages/ai/src/chat/tools.ts's tool output). */
export type SessionStart = {
	toolCallId: string;
	threadId: string;
	slug: string | null;
	techniqueName: string;
	url: string;
	/** Whether this call handed back an unfinished session rather than
	 * creating one (#101). The sheet loads that session's transcript instead
	 * of opening on an empty screen, and skips the opener — the user is
	 * mid-way through, not starting. */
	resumed: boolean;
	/** The assistant's opening line, already persisted as the session's first
	 * message when it's new (see createSessionThread/techniqueSessionOpener)
	 * — the sheet seeds its transcript with this instead of auto-sending a
	 * fake user turn. Absent for a resumed session. */
	opener?: string | null;
};

/** The sessions_start call a message ends on, if any. Mirrors choiceFrom:
 * only an already-finished call (state "output-available") has anything to
 * act on. */
export function sessionStartFrom(message: UIMessage | undefined): SessionStart | null {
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
				opener?: string | null;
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
			opener: output.opener ?? null,
		};
	}
	return null;
}

/** What the session sheet needs once a session has been closed (#117):
 * enough to draw the wrap-up, plus the call id so one completion is only
 * ever reacted to once. */
export type SessionOutcome = {
	toolCallId: string;
	techniqueName: string | null;
	outcomeSummary: string | null;
};

/** The session_complete call a message ends on, if any — the model closing
 * the session it's in. Same shape of check as sessionStartFrom: only a
 * finished call that actually wrote the row (an `error` output means it
 * didn't) has anything to act on. */
export function sessionCompleteFrom(message: UIMessage | undefined): SessionOutcome | null {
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
export function sessionStartIdsIn(messages: UIMessage[]): string[] {
	return messages
		.map((message) => sessionStartFrom(message)?.toolCallId)
		.filter((id): id is string => id !== undefined);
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
			<div data-tool="request_mood_rating" data-component="MoodScaleButtons" className="py-1">
				<Shimmer as="span" className="text-xs italic text-muted-foreground" duration={1.2}>
					Preparing a check-in…
				</Shimmer>
			</div>
		);
	}

	return (
		<div
			data-tool="request_mood_rating"
			data-component="MoodScaleButtons"
			className="flex animate-in fade-in-0 slide-in-from-bottom-1 flex-col gap-1.5 py-1 duration-300"
		>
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
// for, and a way back into it if the sheet was dismissed or this is old
// history being scrolled back through. Always clickable — unlike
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
			opener?: string | null;
		}
		| undefined;

	if (isPending) {
		return (
			<div data-tool="sessions_start" data-component="SessionStartRow" className="py-1">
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
		opener: output.opener ?? null,
	};

	return (
		<div
			data-tool="sessions_start"
			data-component="SessionStartRow"
			className="flex animate-in fade-in-0 slide-in-from-bottom-1 items-center justify-between gap-3 rounded-2xl bg-accent/10 px-4 py-3 duration-300"
		>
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

// The assistant's reply stopped because it ran out of output budget, not
// because it was done (finishReason "length" — see /api/chat's
// messageMetadata). The partial text is already persisted, so the honest fix
// is to say so and offer to keep going rather than leave a sentence hanging
// mid-word with no explanation.
export function TruncatedNotice({ onContinue, disabled }: { onContinue: () => void; disabled: boolean }) {
	return (
		<div className="flex max-w-prose animate-in fade-in-0 items-center gap-2 py-0.5 pl-1 text-xs text-muted-foreground duration-300">
			<Scissors className="size-3.5 shrink-0" aria-hidden />
			<span className="italic">That reply got cut off.</span>
			<Button
				type="button"
				variant="link"
				size="sm"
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
		<Message
			from={isUser ? "user" : "assistant"}
			className="max-w-full animate-in fade-in-0 slide-in-from-bottom-1 duration-300"
		>
			<MessageContent
				className={cn(
					"max-w-prose rounded-2xl border-0 px-4 py-3 text-sm",
					"group-[.is-user]:ml-auto group-[.is-user]:bg-primary group-[.is-user]:text-primary-foreground",
					"group-[.is-assistant]:bg-secondary group-[.is-assistant]:text-foreground"
				)}
			>
				<MessageResponse
					className={cn(
						"break-words text-balance [&>*+*]:mt-2",
						"[&_a]:underline [&_a]:underline-offset-2 [&_a:hover]:no-underline",
						"[&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 [&_li+li]:mt-1"
					)}
					components={MARKDOWN_COMPONENTS}
				>
					{text}
				</MessageResponse>
			</MessageContent>
		</Message>
	);
}

// Shown while waiting for the assistant's first token — signals the
// request is in flight before any message content exists to render.
export function ThinkingIndicator() {
	return (
		<div className="flex animate-in fade-in-0 justify-start duration-300">
			<div className="flex items-center gap-2 rounded-2xl bg-secondary px-4 py-3">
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

export function ChatMessageRow({
	message,
	interactive,
	pickedChoices,
	onSelectOption,
	onDirectMessage,
	onOpenSession,
}: {
	message: UIMessage;
	/** Whether this is the latest, not-yet-superseded turn — controls
	 * whether any present_choices buttons in it are still clickable. */
	interactive: boolean;
	/** Every already-answered present_choices set in the thread, keyed by tool
	 * call id (see pickedChoicesIn) — how a choice row knows to draw its
	 * picked state. */
	pickedChoices?: ReadonlyMap<string, string>;
	onSelectOption: (option: string) => void;
	/** For a card action that needs to prompt for more input rather than
	 * resolve against a canned phrase (see `GoalsCard`'s "Add goal") — drops
	 * an assistant message straight into the thread instead of faking a
	 * user turn. */
	onDirectMessage: (text: string) => void;
	onOpenSession: (session: SessionStart) => void;
}) {
	const isUser = message.role === "user";
	// A quick action's canned message (e.g. "Suggest a technique") — sent to
	// the model like a real turn, but the user never typed it, so it renders
	// nothing here rather than faking a user bubble (see chat-client.tsx's
	// sendHiddenMessage). Metadata isn't persisted (execute.ts only stores
	// `parts`), so this only holds for the turn that's still live in this
	// session — a reloaded thread shows the plain text instead, same
	// trade-off the truncated-notice metadata already makes.
	if (isUser && (message.metadata as { hidden?: boolean } | undefined)?.hidden) {
		return null;
	}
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
		<div className="flex min-w-0 flex-col gap-1">
			{groups.map((group, i) => {
				if (group.type === "text")
					return (
						<div key={i} className={cn("min-w-0 max-w-prose", isUser && "ml-auto")}>
							<MessageBubble isUser={isUser} text={group.text} />
						</div>
					);
				if (group.type === "tools")
					return (
						<div key={i} className="min-w-0 max-w-prose">
							<ToolStatusLine parts={group.parts} />
						</div>
					);
				if (group.type === "mood-scale")
					return (
						<div key={i} className="min-w-0 max-w-prose">
							<MoodScaleButtons part={group.part} interactive={interactive} onSelect={onSelectOption} />
						</div>
					);
				// A session starting/resuming is a system event tied to the thread,
				// not a line the assistant said — center it like the other system
				// cards instead of hugging the assistant's left edge.
				if (group.type === "session-start")
					return (
						<div key={i} className="mx-auto w-full min-w-0 max-w-prose">
							<SessionStartRow part={group.part} onOpen={onOpenSession} />
						</div>
					);
				if (group.type === "card") {
					const Card = CHAT_CARDS[group.part.type];
					if (!Card) return null;
					const centered = CENTERED_CARD_TOOL_TYPES.has(group.part.type);
					return (
						<div key={i} className={cn("min-w-0 max-w-prose", centered && "mx-auto w-full")}>
							<Card part={group.part} onAction={onSelectOption} onDirectMessage={onDirectMessage} />
						</div>
					);
				}
				if (group.type === "card-group")
					return (
						<div key={i} className="min-w-0 max-w-prose">
							<ChatCardGroup
								parts={group.parts}
								onAction={onSelectOption}
								onDirectMessage={onDirectMessage}
							/>
						</div>
					);
				return (
					<div key={i} className="min-w-0 max-w-prose">
						<ChoiceButtons
							part={group.part}
							interactive={interactive}
							picked={
								pickedChoices?.get(
									(group.part as { toolCallId?: string }).toolCallId ?? ""
								) ?? null
							}
							onSelect={onSelectOption}
						/>
					</div>
				);
			})}
		</div>
	);
}
