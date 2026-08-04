"use client";

import { useState } from "react";
import { ArrowUp, Loader2 } from "lucide-react";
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
 * lands back on `/you?technique=` — same contextual opener `/you` already
 * builds for that param (see resolveTechniqueStart) — so the technique
 * isn't lost across the magic-link/OAuth round trip.
 */
export function TechniqueCta({
	techniqueSlug,
	loggedIn,
}: {
	techniqueSlug: string;
	loggedIn: boolean;
}) {
	const [session, setSession] = useState<SessionStart | null>(null);
	const [starting, setStarting] = useState(false);
	const [gateOpen, setGateOpen] = useState(false);

	if (!loggedIn) {
		return (
			<>
				<Button type="button" onClick={() => setGateOpen(true)}>
					<ArrowUp />
					Ask about this in chat
				</Button>
				<Sheet open={gateOpen} onOpenChange={setGateOpen}>
					<SheetContent side="right" className="w-[90%] gap-0 overflow-y-auto p-0 sm:max-w-prose">
						<AuthGateContent
							open={gateOpen}
							loginRedirectTo={`/you?technique=${encodeURIComponent(techniqueSlug)}`}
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
			<Button type="button" disabled={starting} onClick={start}>
				{starting ? <Loader2 className="animate-spin" /> : <ArrowUp />}
				Ask about this in chat
			</Button>
			{session && <SessionSheet session={session} onDismiss={() => setSession(null)} />}
		</>
	);
}
