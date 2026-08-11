"use server";

import { headers } from "next/headers";
import { resolveTechniqueRef, launchTechniqueSession, techniqueSessionOpener } from "@repo/db/queries";
import { auth } from "@/lib/auth";
import type { SessionStart } from "@/src/features/chat/message-row";

export type StartTechniqueSessionResult =
	| { ok: true; session: SessionStart }
	| { ok: false; error: "unauthorized" | "not_found" };

/**
 * The page-agnostic "start a session on this technique" entry point —
 * today only TechniqueCta calls it, but any page can (#121 follow-up):
 * resolves the technique, then defers to launchTechniqueSession for the
 * actual create-or-resume decision (#101), same as the model's own
 * sessions_start tool call. The result is shaped exactly like that tool's
 * output so it can be handed straight to SessionSheet.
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

	const started = await launchTechniqueSession(session.user.id, {
		techniqueId: technique.id,
		techniqueName: technique.name,
		opener,
	});

	return {
		ok: true,
		session: {
			toolCallId: `manual:${started.id}`,
			threadId: started.id,
			slug: started.slug,
			techniqueName: technique.name,
			url: `/sessions/${started.slug ?? started.id}`,
			resumed: started.resumed,
			opener: started.resumed ? null : opener,
		},
	};
}
