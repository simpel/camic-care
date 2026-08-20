"use server";

import { headers } from "next/headers";
import {
	appendSessionStartNotice,
	resolveTechniqueRef,
	launchSession,
	sessionStartPartId,
	techniqueSessionOpener,
} from "@repo/db/queries";
import { auth } from "@/lib/auth";
import type { SessionStart } from "@/src/features/chat/message-row";

export type StartTechniqueSessionResult =
	| { ok: true; session: SessionStart }
	| { ok: false; error: "unauthorized" | "not_found" };

/**
 * The page-agnostic "start a session on this technique" entry point —
 * today only TechniqueCta calls it, but any page can (#121 follow-up):
 * resolves the technique, then defers to launchSession for the
 * actual create-or-resume decision (#101), same as the chat card's own start
 * button (`POST /api/chat/sessions`). The result is shaped like that route's
 * response so it can be handed straight to SessionSheet.
 *
 * Deliberately leaves `context` empty, unlike the chat route: a cold click
 * on a technique's detail page has no conversation behind it to bridge from.
 */
export async function startSessionForTechnique(
	techniqueSlug: string,
): Promise<StartTechniqueSessionResult> {
	const session = await auth.api.getSession({ headers: await headers() });
	if (!session) {
		return { ok: false, error: "unauthorized" };
	}

	const technique = await resolveTechniqueRef(techniqueSlug);
	if (!technique) {
		return { ok: false, error: "not_found" };
	}

	const opener = techniqueSessionOpener(technique.name, technique.tagline, technique.bestForSummary);

	const started = await launchSession(session.user.id, {
		techniqueId: technique.id,
		techniqueName: technique.name,
		opener,
	});

	const url = `/sessions/${started.slug ?? started.id}`;

	// The same main-thread record the chat card's start button leaves
	// (`POST /api/chat/sessions`), so a session started from a technique page
	// is in the transcript too rather than only in /sessions. Never fails the
	// start: the session is open either way.
	try {
		await appendSessionStartNotice(session.user.id, {
			sessionThreadId: started.id,
			slug: started.slug,
			techniqueName: technique.name,
			resumed: started.resumed,
			opener: started.resumed ? null : opener,
			url,
		});
	} catch (err) {
		console.error("[techniques] failed to record the session start", err);
	}

	return {
		ok: true,
		session: {
			toolCallId: sessionStartPartId(started.id),
			threadId: started.id,
			slug: started.slug,
			techniqueName: technique.name,
			url,
			resumed: started.resumed,
			opener: started.resumed ? null : opener,
		},
	};
}
