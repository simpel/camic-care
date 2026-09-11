"use client";

import { useState, type AnchorHTMLAttributes, type ComponentType } from "react";
import type { UIMessage } from "ai";
import { Scissors } from "lucide-react";
import { Shimmer } from "@repo/ui/components/shimmer";
import { Message, MessageContent, MessageResponse } from "@repo/ui/components/ai-elements/message";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { cn } from "@repo/ui/shadcn/lib/utils";
import {
	CHAT_CARDS as SHARED_CHAT_CARDS,
	ChatCardGroup,
	DATA_CARD_IDS,
	cardIdForPart,
	PresentChoicesCard,
	CHOICE_OPT_OUT_LABEL,
	ToolActivity,
	type ChatCardProps,
} from "@repo/ui/chat-cards";
import { UpgradeRequiredCard } from "./upgrade-required-card";
import { SessionReferenceCard } from "./session-reference-card";
import { isSessionKickoff } from "./session-kickoff";
import { TechniqueAvatarBadge } from "./technique-avatar-badge";
import type { SessionTechniqueSummary } from "@repo/db/queries";

// Same card-id → component map as `@repo/ui`'s `CHAT_CARDS`, with two
// synthetic, app-local additions: `upgrade-required` (its CTA is a dialog
// backed by app-only `/api/billing/*` routes, see `upgrade-required-card.tsx`)
// and `session-reference` (#124 — the pointer left in the main thread when a
// session elsewhere completes; app-local because its link target is a page
// route, `@repo/ui` has no business knowing this app's URL shape).
const CHAT_CARDS: Record<string, ComponentType<ChatCardProps>> = {
	...SHARED_CHAT_CARDS,
	"upgrade-required": UpgradeRequiredCard,
	"session-reference": SessionReferenceCard,
};

/** The two app-local parts above carry no view discrimination, so they map
 * straight from part type the way `cardIdForPart` does for single-view tools. */
const APP_CARD_BY_TOOL: Record<string, string> = {
	"tool-upgrade_required": "upgrade-required",
	"tool-session_reference": "session-reference",
};

/** Card id for a part, across both the shared registry and the two app-local
 * additions. The one place this app decides which card draws a tool part. */
function appCardIdForPart(part: UIMessage["parts"][number]): string | null {
	return APP_CARD_BY_TOOL[part.type] ?? cardIdForPart(part);
}

// System-level notices, not assistant speech: a paywall stop and a session's
// end-of-line receipt (in its own thread, or — tool-session_reference — a
// pointer to one elsewhere). Centered in the thread instead of sitting on
// the assistant's left edge like the rest of its turn.
const CENTERED_CARD_IDS = new Set<string>([
	"upgrade-required",
	"session-complete",
	"session-reference",
]);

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

/** A part the server wrote straight into the stream rather than a tool
 * producing it — currently just the offer card. Renders like a tool part and is
 * dispatched through the same card map (see `card-registry.ts`), but it has no
 * call id and no lifecycle: it is written whole or not at all. */
function isDataPart(part: UIMessage["parts"][number]): boolean {
	return part.type.startsWith("data-");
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
 * be matched back to what answered it) and the labels to show. `optional`
 * marks the synthetic greeting card, which is an opening line rather than a
 * question — it never locks the composer (see blockingChoiceIn). */
export type Choice = { toolCallId: string; options: string[]; optional: boolean };

/** The choice set a message ends on, if any — the model is told to call
 * present_choices at most once and last, so the final one is the live offer.
 * Returns null for a pending or empty call, which has nothing to act on.
 *
 * `options` includes the opt-out row PresentChoicesCard appends to every real
 * question, so a reply that picked it still matches its offer in
 * pickedChoicesIn rather than reading as an answer in the user's own words. */
export function choiceFrom(message: UIMessage | undefined): Choice | null {
	if (!message || message.role !== "assistant") return null;
	for (const part of [...message.parts].reverse()) {
		if (part.type !== "tool-present_choices") continue;
		const toolPart = part as { toolCallId?: string; state?: string; output?: unknown };
		if (toolPart.state !== "output-available") return null;
		const output = toolPart.output as { options?: string[]; optional?: boolean } | undefined;
		const options = output?.options ?? [];
		if (options.length === 0 || !toolPart.toolCallId) return null;
		const optional = output?.optional === true;
		return {
			toolCallId: toolPart.toolCallId,
			options: optional ? options : [...options, CHOICE_OPT_OUT_LABEL],
			optional,
		};
	}
	return null;
}

/** The unanswered question the thread is currently waiting on, if any — what
 * locks the composer until it's picked (the user asked for a hard lock, and
 * every real question carries CHOICE_OPT_OUT_LABEL so the lock always has a
 * way out). A pick is sent as the user's next message, so an offer is
 * unanswered exactly when the newest message is still the assistant turn that
 * made it. The synthetic greeting card is `optional` and never blocks. */
export function blockingChoiceIn(messages: UIMessage[]): Choice | null {
	const choice = choiceFrom(messages.at(-1));
	return choice && !choice.optional ? choice : null;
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

/** A started session the UI can act on: enough to link/open the newly spawned
 * session thread. Shape of `POST /api/chat/sessions`'s response, and of the
 * `tool-sessions_start` part it records in the main thread — one type for the
 * live answer and the persisted row, which is why the sheet can open from
 * either without knowing which it got. */
export type SessionStart = {
	toolCallId: string;
	threadId: string;
	slug: string | null;
	techniqueName: string;
	/** The catalogue technique's slug, or null for a generic session. What
	 * the session surface looks its facets up by when it wasn't handed them
	 * (`SessionTechniquePanel`) — a start row persisted before this existed
	 * carries only the name, and the panel degrades to exactly that. */
	techniqueSlug?: string | null;
	/** The technique's facets, when whoever opened this session already had
	 * them in hand: both live start paths resolve the technique server-side
	 * anyway, so the header, strip and badge are on screen in the first paint
	 * rather than a fetch later. */
	technique?: SessionTechniqueSummary | null;
	url: string;
	/** Whether this handed back an unfinished session rather than creating one
	 * (#101). The sheet loads that session's transcript instead
	 * of opening on an empty screen, and skips the opener — the user is
	 * mid-way through, not starting. */
	resumed: boolean;
	/** The assistant's opening line, already persisted as the session's first
	 * message when it's new (see createSessionThread/techniqueSessionOpener)
	 * — the sheet seeds its transcript with this instead of auto-sending a
	 * fake user turn. Absent for a resumed session. */
	opener?: string | null;
};

/** The session-start record a message ends on, if any. Mirrors choiceFrom:
 * only a finished record (state "output-available") has anything to act on —
 * which every one of them is, since the row is written after the session
 * exists rather than streamed while it's being made. */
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
				techniqueSlug?: string | null;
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
			techniqueSlug: output.techniqueSlug ?? null,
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

/** What a tap on the distress scale carries: which end of the session it
 * belongs to and the reading itself, or `null` for a decline. */
export type DistressSubmission = {
	threadId: string;
	phase: "pre" | "post";
	distress: number | null;
};

// Renders the distress_rating tool's output as the 0-10 scale, at the two
// moments a session takes a reading.
//
// Two things differ from MoodScaleButtons above, and both matter. The scale
// runs the other way — 0 is none at all and 10 is as bad as it gets, the SUDS
// convention the exercise widgets already use — so the legend is not the mood
// legend with different numbers. And the tap is recorded by the client
// (POST /api/practice-ratings) rather than waiting for the model to save it:
// these two readings get subtracted from each other, so a `pre` that never
// landed turns its `post` into noise. The value is *also* sent into the
// conversation so the model can respond to it like a person would; that path
// is for the reply, the POST is for the record, and neither depends on the
// other.
//
// Declining is a first-class answer with its own button, not silence. An
// instrument nobody will fill in is a finding about the instrument, and a
// decline recorded as absent data hides it.
function DistressScaleButtons({
	part,
	interactive,
	onSubmit,
}: {
	part: UIMessage["parts"][number];
	interactive: boolean;
	onSubmit: (submission: DistressSubmission) => void;
}) {
	const [submitting, setSubmitting] = useState(false);
	const toolPart = part as Extract<typeof part, { type: "dynamic-tool" }> & {
		state?: string;
		output?: unknown;
	};
	if (toolPart.state === "output-error") return null;

	const output = toolPart.output as
		| { phase?: unknown; question?: string | null; min?: number; max?: number; threadId?: unknown }
		| undefined;
	const isPending = toolPart.state !== "output-available";

	if (isPending) {
		return (
			<div data-tool="distress_rating" data-component="DistressScaleButtons" className="py-1">
				<Shimmer as="span" className="text-xs italic text-muted-foreground" duration={1.2}>
					Preparing a reading…
				</Shimmer>
			</div>
		);
	}

	// Both are the tool's own echo of what it was called with, but this row
	// posts a write, so neither is assumed: without a phase and a thread there
	// is nothing coherent to record and the buttons would be a lie.
	const phase = output?.phase === "pre" || output?.phase === "post" ? output.phase : null;
	const threadId = typeof output?.threadId === "string" ? output.threadId : null;
	if (!phase || !threadId) return null;

	const min = output?.min ?? 0;
	const max = output?.max ?? 10;
	const ratings = Array.from({ length: max - min + 1 }, (_, i) => min + i);

	const handleClick = (distress: number | null) => {
		if (submitting || !interactive) return;
		setSubmitting(true);
		onSubmit({ threadId, phase, distress });
	};

	return (
		<div
			data-tool="distress_rating"
			data-component="DistressScaleButtons"
			className="flex animate-in fade-in-0 slide-in-from-bottom-1 flex-col gap-1.5 py-1 duration-300"
		>
			<p className="text-sm text-muted-foreground">
				{output?.question || "How bad does it feel right now?"}
			</p>
			<div className="flex flex-wrap gap-1.5">
				{ratings.map((rating) => (
					<Button
						key={rating}
						type="button"
						variant="outline"
						size="sm"
						disabled={!interactive || submitting}
						onClick={() => handleClick(rating)}
					>
						{rating}
					</Button>
				))}
			</div>
			<div className="flex flex-wrap items-center gap-x-3 gap-y-1">
				<p className="text-xs text-muted-foreground/70">
					{min} = none at all · {max} = as bad as it gets
				</p>
				<Button
					type="button"
					variant="ghost"
					size="sm"
					className="h-auto px-1 py-0 text-xs text-muted-foreground/70"
					disabled={!interactive || submitting}
					onClick={() => handleClick(null)}
				>
					Rather not say
				</Button>
			</div>
		</div>
	);
}

// The inline record of a session having been started: what it's for, and a
// way back into it if the sheet was dismissed or this is old history being
// scrolled back through. Always clickable — unlike present_choices/
// request_mood_rating, and unlike the technique card's own start button,
// reopening a session that already exists isn't a stale offer, it's that
// session's permanent entry point.
//
// Written by `appendSessionStartNotice` (packages/db) and appended
// optimistically by `chat-client.tsx`'s `startSession`, under the same
// `toolCallId` — never by a model tool, which is why the part type outlives
// the `sessions_start` tool it's named after.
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
			techniqueSlug?: string | null;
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
		techniqueSlug: output.techniqueSlug ?? null,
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

function MessageBubble({
	isUser,
	text,
	techniqueSlug,
}: {
	isUser: boolean;
	text: string;
	techniqueSlug?: string | null;
}) {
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
			{!isUser && techniqueSlug && (
				<div className="pt-0.5 pl-1">
					<TechniqueAvatarBadge techniqueSlug={techniqueSlug} />
				</div>
			)}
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
	| { type: "text"; text: string; techniqueSlug?: string | null }
	| { type: "tools"; parts: UIMessage["parts"][number][] }
	| { type: "choice"; part: UIMessage["parts"][number] }
	| { type: "mood-scale"; part: UIMessage["parts"][number] }
	| { type: "distress-scale"; part: UIMessage["parts"][number] }
	| { type: "session-start"; part: UIMessage["parts"][number] }
	| { type: "card"; part: UIMessage["parts"][number] }
	| { type: "card-group"; parts: UIMessage["parts"][number][] };

// The UI-only tools (packages/ai/src/chat/tools.ts) plus the session-start
// record: none of these render as a "used a tool" status line —
// present_choices/request_mood_rating fetch nothing at all, and a session
// start isn't background activity but a session to walk into — so all three
// get their own interactive row instead of folding into one.
const UI_TOOL_GROUPS: Record<
	string,
	"choice" | "mood-scale" | "distress-scale" | "session-start"
> = {
	"tool-present_choices": "choice",
	"tool-request_mood_rating": "mood-scale",
	"tool-distress_rating": "distress-scale",
	"tool-sessions_start": "session-start",
};

export function ChatMessageRow({
	message,
	interactive,
	pickedChoices,
	onSelectOption,
	onDirectMessage,
	onOpenSession,
	onStartSession,
	sessionStartPending,
	onDismissOffer,
	onSubmitDistress,
	isSession = false,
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
	/** Opens a practice session from a technique card's start button
	 * (`POST /api/chat/sessions`). Optional because a read-only transcript
	 * (`ThreadHistoryView`) passes none — a finished session's scrollback
	 * offers no buttons, and `TechniqueCard` draws none without a handler. */
	onStartSession?: ChatCardProps["onStartSession"];
	sessionStartPending?: boolean;
	/** Resolves the technique card's "Not for me" tap
	 * (`POST /api/chat/offers/dismiss`). Same optionality as `onStartSession`
	 * and for the same reason — a read-only transcript passes neither. */
	onDismissOffer?: ChatCardProps["onDismissOffer"];
	/** Records a tap on the session's distress scale
	 * (`POST /api/practice-ratings`, then the value into the conversation).
	 * Same optionality as the two above: a read-only transcript draws no
	 * buttons, and `DistressScaleButtons` needs somewhere to send a reading
	 * before it offers any. */
	onSubmitDistress?: (submission: DistressSubmission) => void;
	/** Whether this row belongs to a session thread — the one place the
	 * kickoff turn (session-kickoff.ts) can appear, and so the only place it
	 * is hidden. */
	isSession?: boolean;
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
	// The session kickoff (session-kickoff.ts) — the same "never typed, never
	// drawn" case as the metadata check above, but matched on the persisted
	// text so it still holds on a session reopened long after the tab that
	// sent it. Only inside a session, where it's the one message it can be.
	if (isSession && isSessionKickoff(message)) {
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
		(p) => (p.type === "text" && p.text.trim().length > 0) || isToolPart(p) || isDataPart(p)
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
	/** Server-placed offers, held back so they land under the reply — see the
	 * branch below. */
	const offerParts: UIMessage["parts"][number][] = [];
	for (const part of renderableParts) {
		if (part.type === "text") {
			const partTechniqueSlug =
				(part as { techniqueSlug?: string }).techniqueSlug ??
				(message.metadata as { techniqueSlug?: string } | undefined)?.techniqueSlug ??
				null;
			groups.push({ type: "text", text: part.text, techniqueSlug: partTechniqueSlug });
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
		// from that fold (see DATA_CARD_IDS) and always keeps its own
		// "card" group instead, since it ends a session on its own turn.
		const cardId = appCardIdForPart(part);
		// An offer is not a data pull, so it never joins the tabbed fold below —
		// same exclusion `session-complete` gets, and for the same reason: it is
		// a thing to act on rather than a panel of numbers.
		//
		// Held back and appended after every other group, whatever order it
		// arrived in. The server writes it before the model's stream is merged
		// so it is on screen while the reply is still coming, but it reads as an
		// offer *about* the reply — the prompt tells the model to frame it as
		// something below what it just said, and a card above the sentence
		// introducing it would make that framing a lie.
		if (part.type === "data-offer") {
			offerParts.push(part);
			continue;
		}
		if (cardId && DATA_CARD_IDS.has(cardId)) {
			const last = groups.at(-1);
			if (last?.type === "card-group") {
				last.parts.push(part);
			} else {
				groups.push({ type: "card-group", parts: [part] });
			}
			continue;
		}
		if (cardId && CHAT_CARDS[cardId]) {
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

	for (const part of offerParts) {
		groups.push({ type: "card", part });
	}

	return (
		<div className="flex min-w-0 flex-col gap-1">
			{groups.map((group, i) => {
				if (group.type === "text")
					return (
						<div key={i} className={cn("min-w-0 max-w-prose", isUser && "ml-auto")}>
							<MessageBubble isUser={isUser} text={group.text} techniqueSlug={group.techniqueSlug} />
						</div>
					);
				if (group.type === "tools")
					return (
						<div key={i} className="min-w-0 max-w-prose">
							<ToolActivity parts={group.parts} />
						</div>
					);
				if (group.type === "mood-scale")
					return (
						<div key={i} className="min-w-0 max-w-prose">
							<MoodScaleButtons part={group.part} interactive={interactive} onSelect={onSelectOption} />
						</div>
					);
				// No handler means no buttons — a read-only transcript has nothing
				// to record a reading into, and a scale that looks tappable and
				// silently drops the tap is worse than no scale.
				if (group.type === "distress-scale")
					return onSubmitDistress ? (
						<div key={i} className="min-w-0 max-w-prose">
							<DistressScaleButtons
								part={group.part}
								interactive={interactive}
								onSubmit={onSubmitDistress}
							/>
						</div>
					) : null;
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
					const groupCardId = appCardIdForPart(group.part);
					const Card = groupCardId ? CHAT_CARDS[groupCardId] : undefined;
					if (!Card || !groupCardId) return null;
					const centered = CENTERED_CARD_IDS.has(groupCardId);
					return (
						<div key={i} className={cn("min-w-0 max-w-prose", centered && "mx-auto w-full")}>
							<Card
								part={group.part}
								onAction={onSelectOption}
								onDirectMessage={onDirectMessage}
								onStartSession={onStartSession}
								sessionStartPending={sessionStartPending}
								onDismissOffer={onDismissOffer}
							/>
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
								onStartSession={onStartSession}
								sessionStartPending={sessionStartPending}
								onDismissOffer={onDismissOffer}
							/>
						</div>
					);
				return (
					<div key={i} className="min-w-0 max-w-prose">
						<PresentChoicesCard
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
