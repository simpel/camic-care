"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { deleteIntakeNote, saveIntakeNote, saveProfileFacts } from "@repo/db/queries";
import { refreshFormulationIfStale } from "@repo/ai/intake";
import { auth } from "@/lib/auth";
import {
	intakeFactsSchema,
	intakeNoteSchema,
	normalizeFacts,
	type IntakeFactsValues,
	type IntakeNoteValues,
} from "./schema";

export type SaveResult = { ok: true } | { ok: false; error: string };

/** Turns a failed parse into the single message the toast shows. The form has
 * already put the same complaint under the offending field; this is the
 * backstop for a request that didn't come from the form. */
function firstIssue(error: { issues: { message: string }[] }): string {
	return error.issues[0]?.message ?? "Couldn't save that.";
}

/**
 * Save the structured facts from /profile/intake.
 *
 * Takes all four at once rather than one at a time: they're one block on the
 * page, they blur together, and they share a toast. Re-parses with the same
 * schema the form used — a server action is a public endpoint, so the
 * client-side resolver is a convenience, not the check.
 */
export async function saveIntakeFacts(input: IntakeFactsValues): Promise<SaveResult> {
	const session = await auth.api.getSession({ headers: await headers() });
	if (!session) {
		return { ok: false, error: "You've been signed out. Sign in and try again." };
	}

	const parsed = intakeFactsSchema.safeParse(input);
	if (!parsed.success) {
		return { ok: false, error: firstIssue(parsed.error) };
	}

	await saveProfileFacts(session.user.id, normalizeFacts(parsed.data));

	revalidatePath("/profile/intake");
	return { ok: true };
}

/**
 * Save one topic note, as edited by the person it's about (`source: "user"`).
 *
 * The formulation refresh is deferred rather than awaited: regenerating it
 * costs a model call, and someone tabbing between fields shouldn't wait on
 * one. The stale flag means whichever save lands last picks the work up, and
 * a failure just leaves it for the next chat turn to retry.
 */
export async function saveIntakeNoteAction(input: IntakeNoteValues): Promise<SaveResult> {
	const session = await auth.api.getSession({ headers: await headers() });
	if (!session) {
		return { ok: false, error: "You've been signed out. Sign in and try again." };
	}

	const parsed = intakeNoteSchema.safeParse(input);
	if (!parsed.success) {
		return { ok: false, error: firstIssue(parsed.error) };
	}

	const { topic, content } = parsed.data;

	// Emptying a field removes the note rather than blanking it: a note's
	// existence is what marks a topic covered, so an empty one would leave the
	// intake looking answered while saying nothing. Cleared, it gets asked
	// about again.
	if (content === "") {
		await deleteIntakeNote(session.user.id, topic);
	} else {
		await saveIntakeNote(session.user.id, { topic, content, source: "user" });
	}

	after(() => refreshFormulationIfStale({ userId: session.user.id }));

	revalidatePath("/profile/intake");
	return { ok: true };
}
