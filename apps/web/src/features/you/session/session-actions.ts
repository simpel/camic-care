"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { completeSessionThread } from "@repo/db/queries";
import { auth } from "@/lib/auth";

export type CompleteSessionResult =
	| { ok: true; techniqueName: string | null; outcomeSummary: string | null }
	| { ok: false; error: string };

/**
 * The user-triggered half of session completion (#117): the End session
 * control in the session sheet and on /you/sessions/[slug]. It goes through
 * the same `completeSessionThread` query the model's `session_complete` tool
 * calls, so both triggers set `status: completed` and land on the same
 * wrap-up card — there is no separate "abandoned" state to encode.
 *
 * No outcome text is written here: only the model writes a wrap-up, and
 * inventing one for a manually ended session would put words in its mouth.
 * The card renders its own copy when `outcomeSummary` is null. Ownership and
 * thread kind are enforced inside the query, which throws for a thread that
 * isn't the caller's own session.
 */
export async function completeSession(threadId: string): Promise<CompleteSessionResult> {
	const session = await auth.api.getSession({ headers: await headers() });
	if (!session) {
		return { ok: false, error: "unauthorized" };
	}

	try {
		const completed = await completeSessionThread(session.user.id, { threadId });
		revalidatePath("/you/sessions");
		if (completed.slug) revalidatePath(`/you/sessions/${completed.slug}`);
		return {
			ok: true,
			techniqueName: completed.techniqueName,
			outcomeSummary: completed.outcomeSummary,
		};
	} catch (err) {
		console.error("[session] failed to complete session", err);
		return { ok: false, error: "not_found" };
	}
}
