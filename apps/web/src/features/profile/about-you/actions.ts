"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { deleteIntakeNote, saveIntakeNote } from "@repo/db/queries";
import { refreshFormulationIfStale } from "@repo/ai/intake";
import { auth } from "@/lib/auth";
import { noteSchema, type NoteValues } from "./schema";

export type SaveResult = { ok: true } | { ok: false; error: string };

/** Turns a failed parse into the single message the toast shows. The form has
 * already put the same complaint under the offending field; this is the
 * backstop for a request that didn't come from the form. */
function firstIssue(error: { issues: { message: string }[] }): string {
	return error.issues[0]?.message ?? "Couldn't save that.";
}

/**
 * Save one topic note, as edited by the person it's about (`source: "user"`).
 *
 * The formulation refresh is deferred rather than awaited: regenerating it
 * costs a model call, and someone tabbing between fields shouldn't wait on
 * one. The stale flag means whichever save lands last picks the work up, and
 * a failure just leaves it for the next chat turn to retry.
 */
export async function saveNoteAction(input: NoteValues): Promise<SaveResult> {
	const session = await auth.api.getSession({ headers: await headers() });
	if (!session) {
		return { ok: false, error: "You've been signed out. Sign in and try again." };
	}

	const parsed = noteSchema.safeParse(input);
	if (!parsed.success) {
		return { ok: false, error: firstIssue(parsed.error) };
	}

	const { topic, content } = parsed.data;

	// Emptying a field removes the note rather than blanking it: a note's
	// existence is what marks a topic covered, so an empty one would leave the
	// page looking answered while saying nothing. Cleared, it gets asked
	// about again.
	if (content === "") {
		await deleteIntakeNote(session.user.id, topic);
	} else {
		await saveIntakeNote(session.user.id, { topic, content, source: "user" });
	}

	after(() => refreshFormulationIfStale({ userId: session.user.id }));

	revalidatePath("/profile/about-you");
	return { ok: true };
}
