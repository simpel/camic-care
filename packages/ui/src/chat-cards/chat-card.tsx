"use client";

import type { ReactNode } from "react";
import type { UIMessage } from "ai";
import Link from "next/link";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Shimmer } from "@repo/ui/components/shimmer";
import { cn } from "@repo/ui/shadcn/lib/utils";

import { Heading } from "@repo/ui/components/heading";
import { Card, CardHeader } from "../shadcn/components/ui/card";

/** `data-tool`/`data-component` on every card's rendered root, so a DOM node
 * traces straight back to the tool that produced it and the component that
 * drew it — `data-tool` from `toolNameFromPart`, `data-component` a literal
 * matching the exported name in `./card-registry`'s (or `message-row.tsx`'s)
 * dispatch map, even when the actual JSX comes from a shared helper
 * underneath it (e.g. `SessionWrapUp`, insights-card.tsx's per-kind bodies). */
type DataTraceProps = { tool?: string; component?: string };

/** The tool name a card's `data-tool` traces back to — strips the `tool-`
 * prefix AI SDK puts on a static tool part's `type` (e.g. `"tool-goals_list"`
 * → `"goals_list"`). Not for `"dynamic-tool"` parts (message-row.tsx's
 * present_choices/request_mood_rating/session-start rows), which carry no
 * such prefix to strip and hardcode their own tool name instead. */
export function toolNameFromPart(part: UIMessage["parts"][number]): string {
	return part.type.replace(/^tool-/, "");
}

/**
 * The shared shell every inline tool card renders into (#116), styled as a
 * standalone narrative panel (#122): a single data-tool call in a turn gets
 * this full treatment — headline, content, an explicit "view full" CTA.
 * When more than one data-tool call folds into one turn, `ChatCardGroup`
 * (./chat-card-group.tsx) takes over instead and mounts each card in
 * `mode="content"`, which skips this wrapper and the footer so the group's
 * own tab shell + single CTA own that chrome instead.
 *
 * Cards render straight off a data tool's own output — there is no paired
 * "render this" UI tool. A card is chosen by what the data *is* rather than by
 * which tool produced it, so one component owns one **card id** and reads that
 * shape directly; a multi-view tool maps to several ids. See
 * `./card-registry.ts` for the id → component map and `cardIdForPart`, and
 * `packages/ai/src/chat/tools.ts` for the output contract.
 */
export function ChatCard({
	children,
	tool,
	component,
	className,
}: {
	children: ReactNode;
	/** Extra classes merged onto the `Card` root — e.g. `PresentChoicesCard`'s
	 * highlight gradient, since it's the one card meant to read as the turn's
	 * main call-to-action rather than a neutral data readout. */
	className?: string;
} & DataTraceProps) {
	return (
		<Card
			data-tool={tool}
			data-component={component}
			className={cn(
				"flex animate-in fade-in-0 slide-in-from-bottom-1 transition-all duration-300",
				className
			)}
		>
			{children}
		</Card>
	);
}

function ChatCardHeader({
	title,
	meta,
	icon,
}: {
	title: ReactNode;
	meta?: ReactNode;
	icon?: ReactNode;
}) {
	return (
		<CardHeader className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
			<div className="flex items-center gap-2.5">
				{icon ? <div className="flex items-center justify-center shrink-0">{icon}</div> : null}
				{typeof title === "string" ? (
					<Heading as="h4" size="h6" className="font-semibold text-foreground tracking-tight">
						{title}
					</Heading>
				) : (
					<div className="text-sm font-semibold text-foreground tracking-tight">{title}</div>
				)}
			</div>
			{meta ? <div className="flex items-center gap-1.5 text-xs text-muted-foreground">{meta}</div> : null}
		</CardHeader>
	);
}

function ChatCardBody({
	children,
	tool,
	component,
}: {
	children: ReactNode;
} & DataTraceProps) {
	return (
		<div
			data-tool={tool}
			data-component={component}
			className="flex flex-col gap-2 px-(--card-spacing) text-sm"
		>
			{children}
		</div>
	);
}

/** The "nothing here yet" state, a first-class result rather than an error:
 * a new user has no goals, no reports, and not enough data for an insight. */
function ChatCardEmpty({
	children,
	tool,
	component,
}: {
	children: ReactNode;
} & DataTraceProps) {
	return (
		<p
			data-tool={tool}
			data-component={component}
			className="px-(--card-spacing) py-1 text-xs text-muted-foreground italic"
		>
			{children}
		</p>
	);
}

function ChatCardFooter({ href, children }: { href: string; children: ReactNode }) {
	return (
		<div className="flex justify-end px-(--card-spacing) pt-1">
			<Button variant="outline" size="sm" render={<Link href={href} />} nativeButton={false}>
				{children}
			</Button>
		</div>
	);
}

ChatCard.Header = ChatCardHeader;
ChatCard.Body = ChatCardBody;
ChatCard.Empty = ChatCardEmpty;
ChatCard.Footer = ChatCardFooter;

/** Every card component takes the tool part it renders, plus which shell it's
 * mounted in (#122): `"panel"` (default) draws itself as a full standalone
 * `ChatCard` with a footer CTA — the single-call case. `"content"` draws just
 * the header/body, no wrapper or footer, for embedding as one tab inside
 * `ChatCardGroup`'s tabbed dashboard — the multi-call case. */
/** What a card's start button asks for: a catalogue technique by slug, or a
 * generic session by title when nothing matched. `context` is the sentence
 * the model wrote onto this card — it rides along so the session opens
 * knowing what the conversation was about (see `techniques_search`'s
 * `sessionContext`). */
export type SessionStartRequest = {
	techniqueSlug?: string;
	title?: string;
	context?: string | null;
	/** The `TechniqueOffer` this tap answers, posted back so the offer can be
	 * resolved to what the person actually did with it (`started` vs
	 * `started_generic`, and which candidate they picked). Absent on a card
	 * persisted before offers existed, and when the offer write failed — both
	 * are normal, and the route treats them as "nothing to resolve". */
	offerId?: string | null;
};

export type ChatCardProps = {
	part: UIMessage["parts"][number];
	mode?: "panel" | "content";
	onAction?: (action: string) => void;
	/** Appends an assistant message straight into the thread — for a card
	 * action that needs to prompt the user for more input without faking a
	 * user turn (see `GoalsCard`'s "Add goal"). */
	onDirectMessage?: (text: string) => void;
	/** Opens a practice session (`POST /api/chat/sessions`, wired in
	 * `chat-client.tsx`). Deliberately *not* an `onAction` message: a session
	 * used to start by sending "Let's practice X" back through the model and
	 * hoping it called the session tool, which meant one tap could produce a
	 * different tool call, a clarifying question, or nothing at all. This is
	 * the whole point of the card — tapping it is what starts a session, and
	 * nothing else does. */
	onStartSession?: (start: SessionStartRequest) => void;
	/** Whether a start button is still live. False for a card whose fetch is
	 * already in flight, so a double tap can't open two sessions. */
	sessionStartPending?: boolean;
	/** Resolves a `TechniqueOffer` as `dismissed` (`POST
	 * /api/chat/offers/dismiss`, wired in `chat-client.tsx`) — the card's "Not
	 * for me" control. Fire-and-forget like `onStartSession`, but unlike it
	 * this is a best-effort analytics write with nothing for the tapper to
	 * wait on: the route swallows its own failures, so there is no error state
	 * to surface here either. Only `TechniqueCard` draws a control from this;
	 * every other card ignores it. */
	onDismissOffer?: (offerId: string) => void;
	/** Removes a saved goal directly via server action rather than firing a chat message. */
	onDeleteGoal?: (goalId: string) => Promise<{ ok: boolean; error?: string } | void>;
};

/**
 * Narrows a tool part to its output. A card is mounted the moment the model
 * starts the call, so `pending` (no output yet) and `failed` are both normal
 * states it has to draw, not edge cases.
 */
export function readToolOutput<T>(part: UIMessage["parts"][number]): {
	pending: boolean;
	failed: boolean;
	output: T | undefined;
} {
	// A server-written data part carries its payload directly and has no
	// lifecycle: it is written whole or not at all, so there is no pending or
	// failed state to represent. Reading it here rather than in each card keeps
	// one normalisation instead of a second branch per component — and the
	// distinction is invisible downstream, which is the point: a card should not
	// care whether the model produced its data or the server did.
	if (part.type.startsWith("data-")) {
		const dataPart = part as { data?: unknown };
		return { pending: false, failed: false, output: dataPart.data as T | undefined };
	}
	const toolPart = part as { state?: string; output?: unknown };
	return {
		pending: toolPart.state !== "output-available" && toolPart.state !== "output-error",
		failed: toolPart.state === "output-error",
		output: toolPart.output as T | undefined,
	};
}

/** Placeholder while the call is in flight — uses AI elements Shimmer text component (no spinner). */
export function ChatCardPending({
	label,
	tool,
	component,
}: { label: string } & DataTraceProps) {
	return (
		<div data-tool={tool} data-component={component} className="py-1">
			<Shimmer as="span" className="text-xs" duration={1.2}>
				{label}
			</Shimmer>
		</div>
	);
}

/** Re-exported so the cards in this directory keep importing them from here.
 *
 * They live in `./format` because they are pure and this file is
 * `"use client"` — a directive applies to every export in a module, so keeping
 * them here made a date formatter unusable from a server component. See that
 * file's header; `/admin/decisions` threw on every load in production because
 * of it.
 *
 * Note this re-export is client-side only by construction: anything imported
 * *through* here is a client reference again. The package barrel therefore
 * exports them straight from `./format`. */
export { daysUntil, relativeTime, shortDate } from "./format";
