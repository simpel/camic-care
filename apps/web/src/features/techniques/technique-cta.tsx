"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUp, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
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
 * Logged-out only: `/?technique=` still applies here, unchanged from #121 —
 * `/you` (and this direct-session flow) sit behind the pre-launch gate, so a
 * logged-out click has nowhere to land except the gate-bypassed landing
 * composer, which resolves the same query param into a prefilled message
 * for after sign-up.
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

	if (!loggedIn) {
		return (
			<Button
				render={<Link href={`/?technique=${techniqueSlug}`} />}
				nativeButton={false}
			>
				<ArrowUp />
				Ask about this in chat
			</Button>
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
