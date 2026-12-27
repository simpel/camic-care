"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { saveProfileFacts } from "@repo/db/queries";
import { auth } from "@/lib/auth";
import { normalizeFacts, profileFactsSchema, type ProfileFactsValues } from "./schema";

export type SaveResult = { ok: true } | { ok: false; error: string };

/** Turns a failed parse into the single message the toast shows. The form has
 * already put the same complaint under the offending field; this is the
 * backstop for a request that didn't come from the form. */
function firstIssue(error: { issues: { message: string }[] }): string {
	return error.issues[0]?.message ?? "Couldn't save that.";
}

/**
 * Save the structured facts from /profile.
 *
 * Takes all four at once rather than one at a time: they're one block on the
 * page, they blur together, and they share a toast. Re-parses with the same
 * schema the form used — a server action is a public endpoint, so the
 * client-side resolver is a convenience, not the check.
 */
export async function saveProfileFactsAction(input: ProfileFactsValues): Promise<SaveResult> {
	const session = await auth.api.getSession({ headers: await headers() });
	if (!session) {
		return { ok: false, error: "You've been signed out. Sign in and try again." };
	}

	const parsed = profileFactsSchema.safeParse(input);
	if (!parsed.success) {
		return { ok: false, error: firstIssue(parsed.error) };
	}

	await saveProfileFacts(session.user.id, normalizeFacts(parsed.data));

	revalidatePath("/profile");
	return { ok: true };
}
