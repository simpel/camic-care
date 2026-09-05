"use client";

import { useState, useRef, useEffect } from "react";
import type { UIMessage } from "ai";
import { Bug, Check } from "lucide-react";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@repo/ui/shadcn/components/ui/dialog";
import { SessionWrapUp } from "@repo/ui/chat-cards";
import { ChatClient } from "./chat-client";
import { ThreadHistoryView } from "./thread-history-view";
import { SessionTechniqueChips, SessionTechniqueStrip } from "./session-technique";
import { relativeTime } from "@/lib/relative-time";
import { isProduction } from "@/lib/is-production";
import { copySessionDebugToClipboard } from "./session-debug";

/** Whether the model's own session_complete card is already sitting in this
 * transcript (#117) — see app/sessions/[slug]/page.tsx's original comment,
 * carried over unchanged. */
function hasCompletionCard(messages: { parts: unknown }[]): boolean {
	return messages.some((message) =>
		(Array.isArray(message.parts) ? message.parts : []).some(
			(part) => (part as { type?: string } | null)?.type === "tool-session_complete",
		),
	);
}

export type SessionDetailModalData =
	| {
			kind: "thread";
			thread: {
				id: string;
				title: string | null;
				kind: string;
				status: string | null;
				outcomeSummary: string | null;
				/** The technique's facets, selected by `resolveSessionOrSummary`
				 * — the same `SessionTechniqueSummary` the live sheet is handed
				 * at start, still nested as Prisma returns it. */
				technique: {
					slug: string;
					name: string;
					tagline: string | null;
					bestForSummary: string | null;
					school: { name: string };
					area: { name: string };
					durationMinutesMin: number;
					durationMinutesMax: number;
					effort: string;
					modality: string;
				} | null;
				messages: { id: string; role: string; parts: unknown; createdAt: Date }[];
			};
	  }
	| {
			kind: "summary";
			summary: { title: string; summary: string; createdAt: Date };
	  };

/**
 * The one dialog every `/sessions/{slug}` view renders through (#? — "a
 * session is always in a dialog, never a standalone page", same rule the
 * live SessionSheet already follows for a freshly-started session). Shared
 * by the `(...)sessions/[slug]` intercepted modal (overlays whatever page
 * you clicked from) and the hard-load fallback at `app/sessions/[slug]`
 * (no page to overlay, so it dismisses by navigating to `/you` instead of
 * going back).
 */
export function SessionDetailModal({
	data,
	onDismiss,
}: {
	data: SessionDetailModalData;
	onDismiss: () => void;
}) {
	const [hasCopiedDebug, setHasCopiedDebug] = useState(false);
	const copiedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		return () => {
			if (copiedTimeoutRef.current) clearTimeout(copiedTimeoutRef.current);
		};
	}, []);

	if (data.kind === "summary") {
		const { summary } = data;
		return (
			<Dialog open onOpenChange={(open) => !open && onDismiss()}>
				<DialogContent className="top-4 right-4 bottom-4 left-4 flex h-auto max-h-none w-auto max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-y-auto p-0 sm:max-w-none">
					<DialogHeader className="p-4 sm:p-6">
						<div className="inline-flex w-fit flex-col gap-0.5 rounded-2xl border border-border/50 bg-background/70 px-4 py-2.5 backdrop-blur-2xl">
							<DialogTitle>{summary.title}</DialogTitle>
							<DialogDescription>{relativeTime(summary.createdAt)}</DialogDescription>
						</div>
					</DialogHeader>
					<div className="mx-auto flex w-full max-w-prose flex-col gap-4 px-4 py-8 sm:px-6">
						<p className="text-lg leading-relaxed text-muted-foreground text-balance">{summary.summary}</p>
					</div>
				</DialogContent>
			</Dialog>
		);
	}

	const { thread } = data;
	const initialMessages: UIMessage[] = thread.messages.map((m) => ({
		id: m.id,
		role: m.role as UIMessage["role"],
		parts: m.parts as UIMessage["parts"],
	}));
	const isSession = thread.kind === "session";
	const isCompletedSession = isSession && thread.status === "completed";
	const latestMessageId = thread.messages.at(-1)?.id ?? null;
	// Flattened to the shape the session-technique components take, which is
	// the same shape the live start paths return over the wire — the two hosts
	// of a session draw the identical header and strip.
	const technique = thread.technique
		? {
			...thread.technique,
			school: thread.technique.school.name,
			area: thread.technique.area.name,
		}
		: null;

	async function copyCompletedDebug() {
		const success = await copySessionDebugToClipboard({
			threadId: thread.id,
			status: thread.status ?? "completed",
			outcome: {
				techniqueName: technique?.name,
				outcomeSummary: thread.outcomeSummary,
			},
			technique,
			messages: thread.messages,
			url: typeof window !== "undefined" ? window.location.href : undefined,
			timestamp: new Date().toISOString(),
			userAgent: typeof navigator !== "undefined" ? navigator.userAgent : undefined,
		});
		if (success) {
			setHasCopiedDebug(true);
			if (copiedTimeoutRef.current) clearTimeout(copiedTimeoutRef.current);
			copiedTimeoutRef.current = setTimeout(() => setHasCopiedDebug(false), 2000);
		}
	}

	return (
		<Dialog open onOpenChange={(open) => !open && onDismiss()}>
			<DialogContent className="top-4 right-4 bottom-4 left-4 flex h-auto max-h-none w-auto max-w-none translate-x-0 translate-y-0 flex-col gap-0 p-0 sm:max-w-none">
				<DialogHeader className="p-4 sm:p-6">
					<div className="inline-flex w-fit flex-col gap-0.5 rounded-2xl border border-border/50 bg-background/70 px-4 py-2.5 backdrop-blur-2xl">
						<DialogTitle className="flex items-center gap-2">
							{thread.title ?? "Untitled conversation"}
							{isSession && (
								<Badge variant={thread.status === "completed" ? "secondary" : "default"}>
									{thread.status === "completed" ? "Completed" : "In progress"}
								</Badge>
							)}
						</DialogTitle>
						{isSession && technique && <DialogDescription>{technique.name}</DialogDescription>}
					</div>
					{isSession && technique && <SessionTechniqueChips technique={technique} className="pt-3" />}
				</DialogHeader>
				<div className="mx-auto flex w-full container-narrow flex-1 flex-col overflow-y-auto">
					{isCompletedSession ? (
						latestMessageId ? (
							<ThreadHistoryView threadId={thread.id} anchorId={latestMessageId} isSession />
						) : (
							<p className="py-8 text-center text-sm text-muted-foreground">Nothing here yet.</p>
						)
					) : (
						<ChatClient
							threadId={thread.id}
							initialMessages={initialMessages}
							isSession={isSession}
							technique={technique}
							// A session reached by its permalink before anyone
							// replied in it is as unstarted as one just opened
							// from a card, and gets the same first turn
							// (`SESSION_KICKOFF_MESSAGE`). A no-op on every
							// session with a reply already in it, which is most.
							autoKickoff={isSession}
							transcriptLead={
								isSession && technique ? <SessionTechniqueStrip technique={technique} /> : null
							}
						/>
					)}
					{isCompletedSession && !hasCompletionCard(thread.messages) && (
						<div className="pb-8">
							<SessionWrapUp
								techniqueName={technique?.name}
								outcomeSummary={thread.outcomeSummary}
								backHref={null}
							/>
						</div>
					)}
				</div>
				{isCompletedSession && (
					<DialogFooter className="flex items-center justify-between p-4 sm:p-6">
						{!isProduction() ? (
							<Button
								type="button"
								variant="ghost"
								size="sm"
								onClick={copyCompletedDebug}
							>
								{hasCopiedDebug ? (
									<>
										<Check className="mr-1.5 size-4 text-emerald-500" />
										<span>Copied debug data</span>
									</>
								) : (
									<>
										<Bug className="mr-1.5 size-4" />
										<span>Copy debug data</span>
									</>
								)}
							</Button>
						) : (
							<div />
						)}
						<Button type="button" variant="outline" onClick={onDismiss}>
							Back to main thread
						</Button>
					</DialogFooter>
				)}
			</DialogContent>
		</Dialog>
	);
}
