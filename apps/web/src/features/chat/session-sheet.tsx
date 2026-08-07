"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
} from "@repo/ui/shadcn/components/ui/sheet";
import { SessionWrapUp } from "@repo/ui/chat-cards";
import { toast } from "sonner";
import { ChatClient } from "./chat-client";
import { completeSession } from "./session-actions";
import type { SessionOutcome, SessionStart } from "./message-row";

/** One toast id for the whole end-session flow (apps/web/CLAUDE.md save-state
 * rule 3) — tapping End session twice replaces its own toast. */
const END_SESSION_TOAST = "end-session";

// A session lives in a fully distinct screen (#105): technique name, an
// in-progress indicator, and its own accent — a bottom ChoiceSheet reads as
// "pick one and keep talking here", but a session is its own place, hence the
// wide side sheet with a nested, independently-scoped ChatClient rather than
// folding its messages into the main thread's own transcript.
//
// Page-agnostic by construction (#121 follow-up): a `SessionStart` can come
// from a message the model just produced (chat-client.tsx's own
// sessionStartFrom) or from a deliberate click anywhere else in the app —
// today, a technique detail page's CTA (technique-cta.tsx) — via
// startTechniqueSession. Either way this component only needs the resulting
// thread id and a dismiss handler; it doesn't care who opened it.
//
// Ending it (#117) has two triggers and one path: the model calling
// session_complete (which the nested ChatClient reports back via
// onSessionComplete) and this footer's End session control (the
// completeSession server action). Both flip the thread to completed; both end
// on the same wrap-up, then a hand-back to wherever it was opened from. The
// difference is only where the wrap-up is drawn: the model's own call already
// renders its card inline in the transcript, so re-drawing it in the footer
// would show the same text twice — a manual end has no such card, so the
// footer draws one.
export function SessionSheet({ session, onDismiss }: { session: SessionStart; onDismiss: (completed?: boolean) => void }) {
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
			<SheetContent
				side="right"
				className="w-[90vw] max-w-none data-[side=right]:sm:max-w-none gap-0"
			>
				<SheetHeader className="border-b-2 border-accent">
					<SheetTitle>{session.techniqueName}</SheetTitle>
					<SheetDescription>{outcome ? "Completed" : "In progress"}</SheetDescription>
				</SheetHeader>
				<div className="flex flex-1 flex-col overflow-y-auto">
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
						autoSendInitialInput={!session.resumed}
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
							<Button type="button" variant="outline" onClick={() => onDismiss(true)}>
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
