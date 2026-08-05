"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Loader2, MessageSquareShare } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Sheet, SheetContent } from "@repo/ui/shadcn/components/ui/sheet";
import { AuthGateContent } from "@/src/features/auth/gate-content";
import { SessionSheet } from "../chat/session-sheet";
import type { SessionStart } from "../chat/message-row";
import { startSessionForTechnique } from "./start-session-action";

/** apps/web/CLAUDE.md save-state rule 3: one stable id for this flow. */
const START_SESSION_TOAST = "start-technique-session";

/**
 * Technique detail page CTA (#121, page-agnostic follow-up): opens a
 * session directly in the same side sheet a mid-conversation
 * `sessions_start` tool call uses (session-sheet.tsx), rather than sending
 * the visitor through `/`'s landing composer first — the click already says
 * "start this", nothing left to confirm.
 *
 * Logged-out: opens a sheet too, not a redirect — the product is still
 * gated pre-launch (`proxy.ts`), so it hosts the same `AuthGateContent` the
 * homepage composer's `JoinWaitlistDialog` uses (waitlist pitch, invite
 * code, log in), just in a Sheet instead of a Dialog since this page
 * already reaches for one for the (eventual) session. A successful sign-in
 * lands back on this exact page (`usePathname`, not a fixed `/you?technique=`
 * — the visitor asked to start this technique from here, so here is where
 * she should land) with the CTA now showing as logged-in, one more click
 * away from the session it was already offering.
 */
export function TechniqueCta({
	techniqueSlug,
	loggedIn,
}: {
	techniqueSlug: string;
	loggedIn: boolean;
}) {
	const pathname = usePathname();
	const [session, setSession] = useState<SessionStart | null>(null);
	const [starting, setStarting] = useState(false);
	const [gateOpen, setGateOpen] = useState(false);

	if (!loggedIn) {
		return (
			<>
				<div className="fixed bottom-6 left-1/2 z-40 -translate-x-1/2">
					<Button
						type="button"
						size="lg"
						onClick={() => setGateOpen(true)}
					>
						Start a session
						<MessageSquareShare />
					</Button>
				</div>
				<Sheet open={gateOpen} onOpenChange={setGateOpen}>
					<SheetContent side="right" className="w-[95%] gap-0 overflow-y-auto p-0 sm:max-w-prose">
						<AuthGateContent
							open={gateOpen}
							loginRedirectTo={pathname}
							onCodeRedeemed={() => setGateOpen(false)}
						/>
					</SheetContent>
				</Sheet>
			</>
		);
	}

	async function start() {
		if (starting) return;
		setStarting(true);
		toast.loading("Starting session…", { id: START_SESSION_TOAST });
		try {
			const result = await startSessionForTechnique(techniqueSlug);
			if (!result.ok) {
				toast.error("Couldn’t start this session", { id: START_SESSION_TOAST });
				return;
			}
			toast.success(result.session.resumed ? "Resumed session" : "Session started", {
				id: START_SESSION_TOAST,
			});
			setSession(result.session);
		} catch {
			toast.error("Couldn’t start this session", { id: START_SESSION_TOAST });
		} finally {
			setStarting(false);
		}
	}

	return (
		<>
			<div className="fixed bottom-6 left-1/2 z-40 -translate-x-1/2">
				<Button
					type="button"
					size="lg"
					disabled={starting}
					onClick={start}
				>
					Start this session
					{starting ? <Loader2 className="animate-spin" /> : <MessageSquareShare />}
				</Button>
			</div>
			{session && <SessionSheet session={session} onDismiss={() => setSession(null)} />}
		</>
	);
}
