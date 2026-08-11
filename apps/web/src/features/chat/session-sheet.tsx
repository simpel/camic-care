"use client";

import { useState } from "react";
import type { UIMessage } from "ai";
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
import type { SessionOutcome, SessionStart } from "./message-row";

// A session lives in a fully distinct screen (#105): technique name, an
// in-progress indicator, and its own accent — a near-fullscreen dialog (not a
// side sheet, #123 — sized to the viewport minus a small margin, which reads
// better than a fixed-width panel once the composer + transcript have to fit
// on a phone) with a nested, independently-scoped ChatClient rather than
// folding its messages into the main thread's own transcript.
//
// Page-agnostic by construction (#121 follow-up): a `SessionStart` can come
// from a message the model just produced (chat-client.tsx's own
// sessionStartFrom) or from a deliberate click anywhere else in the app —
// today, a technique detail page's CTA (technique-cta.tsx) — via
// startTechniqueSession. Either way this component only needs the resulting
// thread id and a dismiss handler; it doesn't care who opened it.
//
// Ending it (#117) is the model calling session_complete — either the
// exercise finishing naturally or the composer's "End session" button asking
// for it — reported back via onSessionComplete. Leaving is a separate thing
// (#123): X/Esc/backdrop, or navigating away entirely, just closes this
// dialog and leaves the session thread exactly as it was — in_progress,
// resumable later via the SessionStartRow card still sitting in the main
// thread (message-row.tsx) or `/sessions`. Only "Back to main thread" (once
// `outcome` is set) or the composer's own button end anything; nothing here
// asks the closing question as a side effect of the user just trying to
// leave.
export function SessionSheet({ session, onDismiss }: { session: SessionStart; onDismiss: (outcome?: SessionOutcome) => void }) {
	const [outcome, setOutcome] = useState<SessionOutcome | null>(null);
	const [drawWrapUp, setDrawWrapUp] = useState(false);

	// A fresh session's opener is already persisted as the thread's first
	// message server-side (createSessionThread) — seeding it here too means
	// the dialog opens on it immediately, no fetch, and the composer starts
	// empty and waiting rather than auto-sending a fake user turn.
	const openerMessages: UIMessage[] =
		!session.resumed && session.opener
			? [
				{
					id: `opener-${session.threadId}`,
					role: "assistant",
					parts: [{ type: "text" as const, text: session.opener }],
				},
			]
			: [];

	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open) onDismiss(outcome ?? undefined);
			}}
		>
			<DialogContent className="top-4 right-4 bottom-4 left-4 flex h-auto max-h-none w-auto max-w-none translate-x-0 translate-y-0 flex-col gap-0 p-0 sm:max-w-none">
				<DialogHeader className="border-b-2 border-accent p-4 sm:p-6">
					<DialogTitle>{session.techniqueName}</DialogTitle>
					<DialogDescription>{outcome ? "Completed" : "In progress"}</DialogDescription>
				</DialogHeader>
				<div className="flex flex-1 flex-col overflow-y-auto">
					<ChatClient
						threadId={session.threadId}
						// A resumed session (#101) opens on what the user already did
						// in it, loaded straight away via `history` below. A fresh one
						// opens on its persisted opener instead — the assistant speaks
						// first, nothing is auto-sent as if the user typed it.
						initialMessages={openerMessages}
						isSession
						history={session.resumed ? { auto: true } : undefined}
						basePath="/sessions"
						onSessionComplete={(completed) => {
							setOutcome(completed);
							setDrawWrapUp(false);
						}}
					/>
				</div>
				{outcome && (
					<DialogFooter className="p-4 sm:p-6">
						{drawWrapUp && (
							<SessionWrapUp
								techniqueName={outcome.techniqueName}
								outcomeSummary={outcome.outcomeSummary}
								backHref={null}
							/>
						)}
						<Button type="button" variant="outline" onClick={() => onDismiss(outcome)}>
							Back to main thread
						</Button>
					</DialogFooter>
				)}
			</DialogContent>
		</Dialog>
	);
}
