"use client";

import { useState } from "react";
import { toast } from "sonner";
import type { StartSessionRequest, StartSessionResponse } from "./types";

const START_TOAST = "start-session";

/** Starts (or continues) a session. Only ever called from a button press. */
export function useStartSession(onStarted: (session: StartSessionResponse) => void) {
	const [starting, setStarting] = useState<string | null>(null);

	async function start(request: StartSessionRequest) {
		if (starting) return;
		setStarting(request.techniqueSlug);
		toast.loading("Starting your session…", { id: START_TOAST });
		try {
			const res = await fetch("/api/sessions", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(request),
			});
			if (!res.ok) throw new Error(`start failed: ${res.status}`);
			const session = (await res.json()) as StartSessionResponse;
			toast.success(session.resumed ? "Picking up where you left off" : "Session started", {
				id: START_TOAST,
			});
			onStarted(session);
		} catch (err) {
			console.error("[sessions] failed to start", err);
			toast.error("Couldn't start the session. Try again.", { id: START_TOAST });
		} finally {
			setStarting(null);
		}
	}

	return { start, starting };
}
