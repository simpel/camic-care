"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { hasPendingMessage } from "@/lib/pending-message";

/**
 * `/you` (the dashboard) is where sign-in's `callbackURL` and onboarding's
 * own redirect both land (#118) — neither needs to know about a message
 * stashed by the homepage composer before auth. This is the one thing that
 * does: on mount, if a message is waiting, bounce straight to `/you/session`
 * (the main thread's return landing, #102) instead of rendering the
 * dashboard, so the session page's own mount effect can pick it up and send
 * it. Renders nothing either way — a normal `/you` visit with no pending
 * message leaves the dashboard exactly as it was.
 */
export function PendingMessageRedirect() {
	const router = useRouter();

	useEffect(() => {
		if (hasPendingMessage()) {
			router.replace("/you/session");
		}
	}, [router]);

	return null;
}
