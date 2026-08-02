"use client";

import type { ReactNode } from "react";
import type { UIMessage } from "ai";
import Link from "next/link";
import { Shimmer } from "@repo/ui/components/shimmer";

/**
 * The shared shell every inline tool card renders into (#116).
 *
 * Cards render straight off a data tool's own output — there is no paired
 * "render this" UI tool — so one component owns one tool name and reads that
 * tool's result shape directly. See `./index.ts` for the name → component
 * dispatch map, and `packages/ai/src/chat/tools.ts` for the output contract.
 *
 * Deliberately plain: the visual design of these cards is its own phase
 * (#122). What's fixed here is the structure — header, body, optional
 * footer link — not the look.
 */
export function ChatCard({ children }: { children: ReactNode }) {
	return (
		<div className="flex animate-in fade-in-0 slide-in-from-bottom-1 flex-col gap-2 border-2 border-border bg-secondary/40 px-4 py-3 duration-300">
			{children}
		</div>
	);
}

function ChatCardHeader({ title, meta }: { title: ReactNode; meta?: ReactNode }) {
	return (
		<div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
			<p className="text-sm font-medium">{title}</p>
			{meta ? <p className="text-xs text-muted-foreground">{meta}</p> : null}
		</div>
	);
}

function ChatCardBody({ children }: { children: ReactNode }) {
	return <div className="flex flex-col gap-1.5 text-sm">{children}</div>;
}

/** The "nothing here yet" state, a first-class result rather than an error:
 * a new user has no goals, no reports, and not enough data for an insight. */
function ChatCardEmpty({ children }: { children: ReactNode }) {
	return <p className="text-sm text-muted-foreground">{children}</p>;
}

function ChatCardFooter({ href, children }: { href: string; children: ReactNode }) {
	return (
		<Link href={href} className="text-xs text-muted-foreground underline hover:no-underline">
			{children}
		</Link>
	);
}

ChatCard.Header = ChatCardHeader;
ChatCard.Body = ChatCardBody;
ChatCard.Empty = ChatCardEmpty;
ChatCard.Footer = ChatCardFooter;

/** Every card component takes exactly the tool part it renders. */
export type ChatCardProps = { part: UIMessage["parts"][number] };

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
	const toolPart = part as { state?: string; output?: unknown };
	return {
		pending: toolPart.state !== "output-available" && toolPart.state !== "output-error",
		failed: toolPart.state === "output-error",
		output: toolPart.output as T | undefined,
	};
}

/** Placeholder while the call is in flight — the chat surface has no button
 * to put a spinner in, so it shimmers the text instead (apps/web/CLAUDE.md
 * save-state rule 5). */
export function ChatCardPending({ label }: { label: string }) {
	return (
		<div className="py-1">
			<Shimmer as="span" className="text-xs italic text-muted-foreground" duration={1.2}>
				{label}
			</Shimmer>
		</div>
	);
}

/** Formats a day-granularity date for a card row. */
export function shortDate(iso: string): string {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return iso;
	return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
